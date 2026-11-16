// 학생 입장: 교사가 준 링크(토큰)나 참여 코드로 들어와, 교사 명단의 학년·반·이름과 일치할 때만 세션을 발급한다.
// 명단에 자동 등록하지 않는다. 학생 로그인 계정(auth.users)은 만들지 않는다.
//   action "info"  : 링크 확인 + (같은 기기에 같은 교사의 유효 세션이 있으면) 현재 학생 정보
//   action "enter" : 입장. resume=true 이면 기존 세션을 이어 쓴다(같은 교사일 때만)
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, hmacKey, json, preflight } from "../_shared/common.ts";
import { findSession, touchSession } from "../_shared/student-session.ts";
import {
  ipHash, isLinkToken, newToken, normJoinCode, normName, parseGradeClass, SESSION_IDLE_MS, SESSION_MAX_MS, tokenHash,
} from "../_shared/student.ts";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAIL_PER_IP = 100;   // 학교는 한 IP를 학급 전체가 함께 쓴다
const MAX_FAIL_PER_LINK = 60;

type Link = {
  id: string; teacher_id: string; app_slug: string; content_id: string; class_mode: "auto" | "manual";
  teacher: { teacher_status: string; homeroom_grade: number | null; homeroom_class: number | null };
};

async function findLink(admin: SupabaseClient, b: Record<string, unknown>): Promise<Link | null> {
  let q = admin.from("share_links")
    .select("id, teacher_id, app_slug, content_id, class_mode, expires_at, is_active, teacher:profiles(teacher_status, homeroom_grade, homeroom_class)");
  if (isLinkToken(b.link_token)) q = q.eq("token", b.link_token);
  else {
    const code = normJoinCode(b.join_code);
    if (!code) return null;
    q = q.eq("join_code", code);
  }
  const { data } = await q.maybeSingle();
  // deno-lint-ignore no-explicit-any
  const d = data as any;
  if (!d || !d.is_active) return null;
  if (d.expires_at && new Date(d.expires_at).getTime() <= Date.now()) return null;
  if (d.teacher?.teacher_status !== "verified") return null;
  // 담임 반이 없는 선생님(전담 등)의 '자동' 링크는 학생이 학년·반을 고르는 방식으로 처리한다
  if (d.class_mode === "auto" && !(d.teacher.homeroom_grade && d.teacher.homeroom_class)) d.class_mode = "manual";
  return d as Link;
}

async function redirectFor(admin: SupabaseClient, link: Link): Promise<string> {
  const { data } = await admin.from("apps").select("url").eq("slug", link.app_slug).maybeSingle();
  const base = typeof data?.url === "string" && /^\/(?![\/\\])/.test(data.url) ? data.url : null;
  if (!base) return "/";
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}as=student&c=${encodeURIComponent(link.content_id)}`;
}

const log = (admin: SupabaseClient, link_id: string | null, ip_hash: string, ok: boolean) =>
  admin.from("student_join_attempts").insert({ link_id, ip_hash, ok });

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(req, { error: "bad_request" }, 400); }
  if (!b || (b.action !== "info" && b.action !== "enter")) return json(req, { error: "bad_request" }, 400);

  const admin = adminClient();
  const key = await hmacKey();
  const ip = await ipHash(key, req);
  const since = new Date(Date.now() - WINDOW_MS).toISOString();

  const { count: ipFails } = await admin.from("student_join_attempts").select("id", { count: "exact", head: true })
    .eq("ip_hash", ip).eq("ok", false).gte("created_at", since);
  if ((ipFails ?? 0) >= MAX_FAIL_PER_IP) {
    return json(req, { error: "rate_limited", message: "시도가 너무 많아요. 10분 뒤 다시 해 주세요." }, 429);
  }

  const link = await findLink(admin, b);
  if (!link) {
    await log(admin, null, ip, false);
    return json(req, { error: "link_invalid", message: "링크나 참여 코드가 맞지 않거나 사용이 끝났어요. 선생님께 확인해 주세요." }, 404);
  }

  const fixed = link.class_mode === "auto"
    ? (link.teacher.homeroom_grade && link.teacher.homeroom_class ? { grade: link.teacher.homeroom_grade, class_no: link.teacher.homeroom_class } : null)
    : null;
  const current = await findSession(admin, key, b.session_token);
  const sameTeacher = current && current.teacher_id === link.teacher_id ? current : null;

  if (b.action === "info") {
    const { data: app } = await admin.from("apps").select("name").eq("slug", link.app_slug).maybeSingle();
    return json(req, {
      ok: true,
      class_mode: link.class_mode,
      fixed,                      // 자동 모드에서 교사의 담임 학년·반 (없으면 null)
      app_name: app?.name ?? null,
      current: sameTeacher ? sameTeacher.student : null,
    });
  }

  // ── enter ──
  if (b.resume === true && sameTeacher) {
    const expires_at = await touchSession(admin, sameTeacher);
    return json(req, { ok: true, session_token: b.session_token, expires_at, student: sameTeacher.student, redirect: await redirectFor(admin, link) });
  }

  const { count: linkFails } = await admin.from("student_join_attempts").select("id", { count: "exact", head: true })
    .eq("link_id", link.id).eq("ok", false).gte("created_at", since);
  if ((linkFails ?? 0) >= MAX_FAIL_PER_LINK) {
    return json(req, { error: "rate_limited", message: "시도가 너무 많아요. 10분 뒤 다시 해 주세요." }, 429);
  }

  let gc: { grade: number; class_no: number } | null;
  if (link.class_mode === "auto") {
    gc = fixed;
    if (!gc) return json(req, { error: "no_homeroom", message: "선생님이 아직 담임 반을 설정하지 않았어요. 선생님께 알려 주세요." }, 409);
  } else {
    gc = parseGradeClass(b.grade, b.class_no);
    if (!gc) return json(req, { error: "bad_grade_class", message: "학년과 반을 골라 주세요." }, 400);
  }
  const name = normName(b.name);
  if (name.length < 1 || name.length > 50) return json(req, { error: "bad_name", message: "이름을 입력해 주세요." }, 400);

  const { data: student } = await admin.from("students").select("id, name, grade, class_no")
    .eq("teacher_id", link.teacher_id).eq("grade", gc.grade).eq("class_no", gc.class_no).eq("name", name).maybeSingle();
  if (!student) {
    await log(admin, link.id, ip, false);
    return json(req, { error: "not_in_roster", message: "명단에서 찾지 못했어요. 학년·반·이름을 다시 확인해 주세요." }, 403);
  }
  await log(admin, link.id, ip, true);

  // 같은 기기의 이전 세션은 끝낸다
  if (current) await admin.from("student_sessions").delete().eq("id", current.id);

  const token = newToken();
  const now = Date.now();
  const expires_at = new Date(now + SESSION_IDLE_MS).toISOString();
  const { error } = await admin.from("student_sessions").insert({
    token_hash: await tokenHash(key, token), student_id: student.id, teacher_id: link.teacher_id,
    expires_at, max_expires_at: new Date(now + SESSION_MAX_MS).toISOString(),
  });
  if (error) return json(req, { error: "server_error", message: "잠시 후 다시 시도해 주세요." }, 500);

  // 오래된 세션·시도 기록 정리(가볍게)
  const dayAgo = new Date(now - 86400_000).toISOString();
  await admin.from("student_sessions").delete().lt("max_expires_at", dayAgo);
  await admin.from("student_join_attempts").delete().lt("created_at", dayAgo);

  return json(req, {
    ok: true, session_token: token, expires_at,
    student: { name: student.name, grade: student.grade, class_no: student.class_no },
    redirect: await redirectFor(admin, link),
  });
});
