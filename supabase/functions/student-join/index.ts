// 학생 입장(가명 방식): 교사가 준 링크(토큰)나 참여 코드로 들어와, 교사 명단의 학년·반·번호를 고르고
// (설정에 따라) 비밀 그림 2개로 확인하면 세션을 준다. 학생 실명은 받지도 저장하지도 않는다. 설계: docs/학생-가명-설계.md
//   action "info"      : 링크 확인 + 확인 수준 + (같은 기기에 같은 교사의 유효 세션이 있으면) 그 학생 이름표
//   action "numbers"   : 그 반에 있는 번호 목록 [{ number, ready }] (별명·실명은 주지 않음)
//   action "start"     : 번호를 고름 → 잠김 / 처음 정하기(need "setup") / 비밀 그림 확인(need "picture") / 확인 없음이면 바로 입장
//   action "nicknames" : 그 반에서 아직 안 쓴 별명 6개([다른 별명 보기])
//   action "setup"     : 처음 정하기(별명 + 필요하면 비밀 그림). 아직 아무도 정하지 않았을 때만 저장되고 입장
//   action "enter"     : 번호 + 비밀 그림 확인 → 입장. resume=true 면 같은 기기 세션을 이어 쓴다(같은 교사·확인 없음일 때만)
//   action "class_enter": "학급으로 입장" 링크(entry_mode 'class')만. 번호·별명·비밀 그림 없이 "○학년 ○반" 학급 세션을 준다
//                         (자동: 교사 담임 반 / 수동: 학생이 학년·반만 고름). 같은 기기에 같은 링크·같은 반의 학급 세션이 있으면 그대로 이어 쓴다.
//                         링크의 앱(앱 바구니면 든 앱 모두)이 "학급으로 입장 허용"일 때만. 학생을 모르는 세션이라 학생 정보는 하나도 받지 않는다
//   action "nick_enter": "별명으로 입장" 링크(entry_mode 'nick')만(2026-12-18). 학생 명단 없이 별명만 고르면 그 링크에 묶인 임시 학생
//                         (번호·비밀 그림 없음)을 만들고 학생 세션을 준다. resume=true 면 이 기기가 이 링크로 만든 별명으로 이어 들어온다
//                         (device_key: 기기에만 있는 무작위 열쇠, 서버에는 해시만). 별명 링크의 info·nicknames 도 이 방식으로 답한다.
//                         링크의 앱이 모두 "별명으로 입장 허용"일 때만. 처음 들어온 때부터 1시간이면 세션이 끝나고(이어 들어오기도 안 됨),
//                         링크를 끄거나 바꾸거나 기간이 끝나거나 1시간이 지나면 임시 학생은 지워진다(DB)
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, hmacKey, json, preflight } from "../_shared/common.ts";
import { safeEqual } from "../_shared/code.ts";
import { appsAllowClass, appsAllowNick, findSession, touchSession } from "../_shared/student-session.ts";
import {
  classLabel, ipHash, isLinkToken, isSessionToken, newToken, NICK_MAX_MS, nickDeviceHash, normJoinCode, parseGradeClass, SESSION_IDLE_MS, SESSION_MAX_MS, tokenHash,
} from "../_shared/student.ts";
import {
  isListedNickname, MAX_SECRET_FAILS, parseNumber, parseSecret, requiredLevel, secretMac, studentLabel, suggestNicknames,
  type VerifyLevel,
} from "../_shared/pseudonym.ts";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAIL_PER_IP = 100;   // 학교는 한 IP를 학급 전체가 함께 쓴다
const MAX_FAIL_PER_LINK = 60;
const MAX_CLASS_SESSIONS_PER_LINK = 100;   // 학급 링크 하나로 동시에 들어와 있을 수 있는 기기 수(교실 태블릿은 넉넉히 40대 안팎)
const MAX_NICK_STUDENTS_PER_LINK = 60;      // 별명 링크 하나로 만들 수 있는 별명 학생 수(한 반 + 여유)
const ACTIONS = new Set(["info", "numbers", "start", "nicknames", "setup", "enter", "class_enter", "nick_enter"]);
const NICK_ACTIONS = new Set(["info", "nicknames", "nick_enter"]);

type Link = {
  id: string; teacher_id: string; app_slug: string; content_id: string; class_mode: "auto" | "manual"; entry_mode: "student" | "class" | "nick";
  teacher: { teacher_status: string; homeroom_grade: number | null; homeroom_class: number | null; student_verify: string | null };
};
type Student = {
  id: string; grade: number; class_no: number; number: number | null; nickname: string | null;
  secret_hash: string | null; secret_fails: number; locked_at: string | null;
};
const STUDENT_COLS = "id, grade, class_no, number, nickname, secret_hash, secret_fails, locked_at";

const MSG = {
  rate: { error: "rate_limited", message: "시도가 너무 많아요. 10분 뒤 다시 해 주세요." },
  link: { error: "link_invalid", message: "링크나 참여 코드가 맞지 않거나 사용이 끝났어요. 선생님께 확인해 주세요." },
  homeroom: { error: "no_homeroom", message: "선생님이 아직 담임 반을 설정하지 않았어요. 선생님께 알려 주세요." },
  gc: { error: "bad_grade_class", message: "학년과 반을 골라 주세요." },
  number: { error: "bad_number", message: "내 번호를 골라 주세요." },
  notFound: { error: "not_in_roster", message: "명단에 없는 번호예요. 내 번호를 다시 확인해 주세요." },
  locked: { error: "locked", message: "비밀 그림을 3번 틀려서 잠겼어요. 선생님께 풀어 달라고 하세요." },
  server: { error: "server_error", message: "잠시 후 다시 시도해 주세요." },
  classOnly: { error: "class_link", message: "이 QR 은 학급으로 들어가는 QR 이에요. 다시 찍어 주세요." },
  studentOnly: { error: "student_link", message: "이 QR 은 내 번호로 들어가는 QR 이에요. 다시 찍어 주세요." },
  classApps: { error: "class_not_allowed", message: "이 활동은 학급으로 들어갈 수 없어요. 선생님께 알려 주세요." },
  classFull: { error: "class_full", message: "이 QR 로 들어온 기기가 너무 많아요. 선생님께 알려 주세요." },
  nickOnly: { error: "nick_link", message: "이 QR 은 별명으로 들어가는 QR 이에요. 다시 찍어 주세요." },
  nickApps: { error: "nick_not_allowed", message: "이 활동은 별명으로 들어갈 수 없어요. 선생님께 알려 주세요." },
  nickFull: { error: "nick_full", message: "이 QR 로 들어온 학생이 너무 많아요. 선생님께 알려 주세요." },
  nickPick: { error: "bad_nickname", message: "보기에서 별명을 골라 주세요." },
  device: { error: "bad_request", message: "다시 시도해 주세요." },
};

async function findLink(admin: SupabaseClient, b: Record<string, unknown>): Promise<Link | null> {
  let q = admin.from("share_links")
    .select("id, teacher_id, app_slug, content_id, class_mode, entry_mode, expires_at, is_active, teacher:profiles(teacher_status, homeroom_grade, homeroom_class, student_verify)");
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

/**
 * 이 링크로 들어올 때 확인할 수준: max(교사 선택 ?? 쌤허브 기본값, 링크의 앱들의 최소 수준).
 * 수업 흐름 링크는 그 수업 흐름에 든 모든 앱(수업 중 앱이 바뀌어도 다시 묻지 않게), 앱 링크는 그 앱.
 */
async function levelFor(admin: SupabaseClient, link: Link): Promise<VerifyLevel> {
  const slugs = await linkSlugs(admin, link);
  const [{ data: apps }, { data: def }] = await Promise.all([
    slugs.length ? admin.from("apps").select("min_verify").in("slug", slugs) : Promise.resolve({ data: [] }),
    admin.from("portal_settings").select("value").eq("key", "student_verify_default").maybeSingle(),
  ]);
  return requiredLevel(link.teacher.student_verify, def?.value, (apps ?? []).map((a: { min_verify: string }) => a.min_verify));
}

/** 이 링크로 열리는 앱들(앱 바구니면 든 앱 모두). 학급으로 입장할 수 있는지 볼 때 쓴다 */
async function linkSlugs(admin: SupabaseClient, link: Link): Promise<string[]> {
  if (link.app_slug !== "flow") return [link.app_slug];
  const { data: steps } = await admin.from("lesson_flow_steps").select("app_slug").eq("flow_id", link.content_id);
  return [...new Set((steps ?? []).map((s) => s.app_slug as string))];
}
/** 학급으로 입장할 수 있는 링크인지: 앱이 모두 허락. 앱이 아직 없는 앱 바구니는 들어가서 기다린다 */
async function classOk(admin: SupabaseClient, link: Link): Promise<boolean> {
  const slugs = await linkSlugs(admin, link);
  if (!slugs.length) return link.app_slug === "flow";
  return appsAllowClass(admin, slugs);
}

/** 별명으로 입장할 수 있는 링크인지: 앱이 모두 허락. 앱이 아직 없는 앱 바구니는 들어가서 기다린다 */
async function nickOk(admin: SupabaseClient, link: Link): Promise<boolean> {
  const slugs = await linkSlugs(admin, link);
  if (!slugs.length) return link.app_slug === "flow";
  return appsAllowNick(admin, slugs);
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

/** 학생에게 돌려주는 모양(실명·해시 없음) */
const pub = (s: { id: string; grade: number; class_no: number; number: number | null; nickname: string | null }) =>
  ({ id: s.id, grade: s.grade, class_no: s.class_no, number: s.number, nickname: s.nickname, label: studentLabel(s) });

async function nicknameWords(admin: SupabaseClient) {
  const { data } = await admin.from("nickname_words").select("part, word").eq("is_active", true);
  const adjs: string[] = [], nouns: string[] = [];
  for (const w of data ?? []) (w.part === "adj" ? adjs : nouns).push(w.word as string);
  return { adjs, nouns };
}
async function suggestFor(admin: SupabaseClient, teacher_id: string, gc: { grade: number; class_no: number }) {
  const [{ adjs, nouns }, { data: used }] = await Promise.all([
    nicknameWords(admin),
    admin.from("students").select("nickname").eq("teacher_id", teacher_id).eq("grade", gc.grade).eq("class_no", gc.class_no).not("nickname", "is", null),
  ]);
  return suggestNicknames(adjs, nouns, (used ?? []).map((u) => u.nickname as string));
}

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(req, { error: "bad_request" }, 400); }
  if (!b || !ACTIONS.has(b.action as string)) return json(req, { error: "bad_request" }, 400);

  const admin = adminClient();
  const key = await hmacKey();
  const ip = await ipHash(key, req);
  const since = new Date(Date.now() - WINDOW_MS).toISOString();

  const { count: ipFails } = await admin.from("student_join_attempts").select("id", { count: "exact", head: true })
    .eq("ip_hash", ip).eq("ok", false).gte("created_at", since);
  if ((ipFails ?? 0) >= MAX_FAIL_PER_IP) return json(req, MSG.rate, 429);

  const link = await findLink(admin, b);
  if (!link) {
    await log(admin, null, ip, false);
    return json(req, MSG.link, 404);
  }

  const fixed = link.class_mode === "auto"
    ? (link.teacher.homeroom_grade && link.teacher.homeroom_class ? { grade: link.teacher.homeroom_grade, class_no: link.teacher.homeroom_class } : null)
    : null;
  const current = await findSession(admin, key, b.session_token);

  // ── 학급으로 입장 링크 ──
  if (link.entry_mode === "class") {
    if (b.action !== "info" && b.action !== "class_enter") return json(req, MSG.classOnly, 400);
    if (!(await classOk(admin, link))) return json(req, MSG.classApps, 403);
    const same = current && current.kind === "class" && current.link_id === link.id ? current : null;
    if (b.action === "info") {
      const { data: app } = await admin.from("apps").select("name, join_bg").eq("slug", link.app_slug).maybeSingle();
      return json(req, {
        ok: true, entry_mode: "class", class_mode: link.class_mode, fixed, app_name: app?.name ?? null, app_bg: app?.join_bg ?? null,
        current: same ? { kind: "class", grade: same.grade, class_no: same.class_no, label: classLabel(same) } : null,
      });
    }
    let cgc: { grade: number; class_no: number } | null;
    if (link.class_mode === "auto") {
      cgc = fixed;
      if (!cgc) return json(req, MSG.homeroom, 409);
    } else {
      cgc = parseGradeClass(b.grade, b.class_no);
      if (!cgc) return json(req, MSG.gc, 400);
    }
    const out = async (token: string, expires_at: string) => json(req, { ok: true, session_token: token, expires_at,
      student: { kind: "class", id: null, grade: cgc!.grade, class_no: cgc!.class_no, number: null, nickname: null, label: classLabel(cgc!) },
      redirect: await redirectFor(admin, link) });
    // 같은 기기·같은 링크·같은 반이면 이어 쓴다(QR 을 다시 찍어도 새 세션을 만들지 않음)
    if (same && same.grade === cgc.grade && same.class_no === cgc.class_no && typeof b.session_token === "string") {
      return out(b.session_token, await touchSession(admin, same));
    }
    const now = Date.now();
    const { count: live } = await admin.from("student_sessions").select("id", { count: "exact", head: true })
      .eq("link_id", link.id).gt("expires_at", new Date(now).toISOString());
    if ((live ?? 0) >= MAX_CLASS_SESSIONS_PER_LINK) return json(req, MSG.classFull, 429);
    await log(admin, link.id, ip, true);
    if (current) await admin.from("student_sessions").delete().eq("id", current.id);
    const token = newToken();
    const expires_at = new Date(now + SESSION_IDLE_MS).toISOString();
    const { error } = await admin.from("student_sessions").insert({
      token_hash: await tokenHash(key, token), kind: "class", student_id: null, teacher_id: link.teacher_id,
      grade: cgc.grade, class_no: cgc.class_no, link_id: link.id,
      expires_at, max_expires_at: new Date(now + SESSION_MAX_MS).toISOString(),
    });
    if (error) return json(req, MSG.server, 500);
    return out(token, expires_at);
  }

  // ── 별명으로 입장 링크(학생 명단 없이, 그 링크에 묶인 임시 학생) ──
  if (link.entry_mode === "nick") {
    if (!NICK_ACTIONS.has(b.action as string)) return json(req, MSG.nickOnly, 400);
    if (!(await nickOk(admin, link))) return json(req, MSG.nickApps, 403);
    const deviceHash = isSessionToken(b.device_key) ? await nickDeviceHash(key, link.id, b.device_key) : null;
    // 이 기기가 이 링크로 만든 별명 학생: 살아 있는 세션이 있으면 그 학생, 세션이 끝났으면 기기 열쇠로 찾는다
    type Nick = { id: string; grade: number; class_no: number; number: number | null; nickname: string | null; created_at: string };
    const NICK_COLS = "id, grade, class_no, number, nickname, created_at";
    const endsAt = (st: Nick) => new Date(st.created_at).getTime() + NICK_MAX_MS;   // 처음 들어온 때부터 1시간
    let mine: Nick | null = null;
    if (current && current.kind === "student" && current.nick_link?.id === link.id) {
      const { data } = await admin.from("students").select(NICK_COLS).eq("id", current.student_id).maybeSingle();
      mine = data;
    } else if (deviceHash) {
      const { data } = await admin.from("students").select(NICK_COLS).eq("link_id", link.id).eq("secret_hash", deviceHash).maybeSingle();
      mine = data;
    }
    if (mine && endsAt(mine) <= Date.now() + 60_000) mine = null;   // 1시간이 (거의) 지났으면 이어 들어오지 않는다
    if (b.action === "info") {
      const { data: app } = await admin.from("apps").select("name, join_bg").eq("slug", link.app_slug).maybeSingle();
      return json(req, { ok: true, entry_mode: "nick", class_mode: link.class_mode, fixed, app_name: app?.name ?? null, app_bg: app?.join_bg ?? null,
        current: mine ? { ...pub(mine), can_resume: true } : null });
    }
    // 세션 발급(이 기기의 이전 세션은 끝낸다)
    const issueNick = async (st: Nick) => {
      await log(admin, link.id, ip, true);
      if (current && current.id) await admin.from("student_sessions").delete().eq("id", current.id);
      const token = newToken();
      const now = Date.now();
      const max = Math.min(endsAt(st), now + SESSION_MAX_MS);
      const expires_at = new Date(Math.min(now + SESSION_IDLE_MS, max)).toISOString();
      const { error } = await admin.from("student_sessions").insert({
        token_hash: await tokenHash(key, token), student_id: st.id, teacher_id: link.teacher_id,
        expires_at, max_expires_at: new Date(max).toISOString(), verify_level: "none",
      });
      if (error) return json(req, MSG.server, 500);
      return json(req, { ok: true, session_token: token, expires_at, ends_at: new Date(endsAt(st)).toISOString(),
        student: { ...pub(st), nick: true }, redirect: await redirectFor(admin, link) });
    };
    if (b.action === "nick_enter" && b.resume === true) {
      if (!mine) return json(req, { error: "nick_gone", message: "이 기기에서 쓰던 별명이 없어요. 별명을 새로 골라 주세요." }, 404);
      return issueNick(mine);
    }
    let ngc: { grade: number; class_no: number } | null;
    if (link.class_mode === "auto") {
      ngc = fixed;
      if (!ngc) return json(req, MSG.homeroom, 409);
    } else {
      ngc = parseGradeClass(b.grade, b.class_no);
      if (!ngc) return json(req, MSG.gc, 400);
    }
    if (b.action === "nicknames") return json(req, { ok: true, nicknames: await suggestFor(admin, link.teacher_id, ngc) });
    // nick_enter: 새 별명 학생
    if (!deviceHash) return json(req, MSG.device, 400);
    const { adjs, nouns } = await nicknameWords(admin);
    if (!isListedNickname(adjs, nouns, b.nickname)) return json(req, MSG.nickPick, 400);
    const { count } = await admin.from("students").select("id", { count: "exact", head: true }).eq("link_id", link.id);
    if ((count ?? 0) >= MAX_NICK_STUDENTS_PER_LINK) return json(req, MSG.nickFull, 429);
    // 이 기기의 예전 별명은 지우지 않고 기기 연결만 푼다(같은 기기를 친구가 이어 쓰면 친구 기록이 남게)
    if (mine) await admin.from("students").update({ secret_hash: null }).eq("id", mine.id).eq("link_id", link.id);
    const { data: made, error } = await admin.from("students").insert({
      teacher_id: link.teacher_id, grade: ngc.grade, class_no: ngc.class_no, number: null, nickname: b.nickname,
      link_id: link.id, secret_hash: deviceHash,
    }).select(NICK_COLS).single();
    if (error?.code === "23505") {
      return json(req, { error: "nickname_taken", message: "방금 친구가 고른 별명이에요. 다른 별명을 골라 주세요.", nicknames: await suggestFor(admin, link.teacher_id, ngc) }, 409);
    }
    if (error || !made) return json(req, MSG.server, 500);
    return issueNick(made);
  }
  if (b.action === "class_enter") return json(req, MSG.studentOnly, 400);
  if (b.action === "nick_enter") return json(req, MSG.studentOnly, 400);

  const level = await levelFor(admin, link);
  // 같은 기기의 이전 학생(학생별 입장 세션만. 학급 세션은 학생을 모른다)
  const sameTeacher = current && current.kind === "student" && !current.nick_link && current.teacher_id === link.teacher_id ? current : null;
  // 같은 기기에서 "네, 맞아요"로 이어 들어오기: 확인 없음(none)일 때만. 비밀 그림이면 같은 학생·같은 기기라도 매번 다시 묻는다
  // (1인 1대 태블릿이 교실에 함께 있거나 전담 시간에 기기가 바뀌어도 남의 이름으로 들어가지 못하게).
  const canResume = () => level === "none";

  if (b.action === "info") {
    const { data: app } = await admin.from("apps").select("name, join_bg").eq("slug", link.app_slug).maybeSingle();
    return json(req, {
      ok: true,
      entry_mode: "student",
      class_mode: link.class_mode,
      fixed,                      // 자동 모드에서 교사의 담임 학년·반 (없으면 null)
      app_name: app?.name ?? null, app_bg: app?.join_bg ?? null,
      level,                      // 이번 입장의 확인 방식: "picture" | "none"
      // 같은 기기에서 이어 들어오기: 확인 없음이면 바로, 비밀 그림이면 그 번호의 비밀 그림을 다시 묻는다
      current: sameTeacher ? { ...pub({ ...sameTeacher.student, id: sameTeacher.student_id }), can_resume: canResume() } : null,
    });
  }

  // ── 이어 들어오기 ──
  if (b.action === "enter" && b.resume === true && sameTeacher && canResume()) {
    const expires_at = await touchSession(admin, sameTeacher);
    return json(req, { ok: true, session_token: b.session_token, expires_at, student: pub({ ...sameTeacher.student, id: sameTeacher.student_id }),
      redirect: await redirectFor(admin, link) });
  }

  // ── 반 정하기(자동: 담임 반 / 수동: 학생이 고름) ──
  let gc: { grade: number; class_no: number } | null;
  if (link.class_mode === "auto") {
    gc = fixed;
    if (!gc) return json(req, MSG.homeroom, 409);
  } else {
    gc = parseGradeClass(b.grade, b.class_no);
    if (!gc) return json(req, MSG.gc, 400);
  }

  if (b.action === "numbers") {
    const { data } = await admin.from("students").select("number, nickname")
      .eq("teacher_id", link.teacher_id).eq("grade", gc.grade).eq("class_no", gc.class_no).not("number", "is", null).order("number");
    return json(req, { ok: true, numbers: (data ?? []).map((s) => ({ number: s.number, ready: !!s.nickname })) });
  }
  if (b.action === "nicknames") {
    return json(req, { ok: true, nicknames: await suggestFor(admin, link.teacher_id, gc) });
  }

  // 여기부터는 실패가 쌓이면 막는다(링크 단위)
  const { count: linkFails } = await admin.from("student_join_attempts").select("id", { count: "exact", head: true })
    .eq("link_id", link.id).eq("ok", false).gte("created_at", since);
  if ((linkFails ?? 0) >= MAX_FAIL_PER_LINK) return json(req, MSG.rate, 429);

  // 세션 발급(같은 기기의 이전 세션은 끝낸다)
  async function issue(student: { id: string; grade: number; class_no: number; number: number | null; nickname: string | null }, verified: VerifyLevel) {
    await log(admin, link!.id, ip, true);
    if (current) await admin.from("student_sessions").delete().eq("id", current.id);
    const token = newToken();
    const now = Date.now();
    const expires_at = new Date(now + SESSION_IDLE_MS).toISOString();
    const { error } = await admin.from("student_sessions").insert({
      token_hash: await tokenHash(key, token), student_id: student.id, teacher_id: link!.teacher_id,
      expires_at, max_expires_at: new Date(now + SESSION_MAX_MS).toISOString(), verify_level: verified,
    });
    if (error) return json(req, MSG.server, 500);
    // 오래된 세션·시도 기록 정리(가볍게)
    const dayAgo = new Date(now - 86400_000).toISOString();
    await admin.from("student_sessions").delete().lt("max_expires_at", dayAgo);
    await admin.from("student_join_attempts").delete().lt("created_at", dayAgo);
    return json(req, { ok: true, session_token: token, expires_at, student: pub(student), redirect: await redirectFor(admin, link!) });
  }

  const number = parseNumber(b.number);
  if (!number) return json(req, MSG.number, 400);
  const { data: found } = await admin.from("students").select(STUDENT_COLS)
    .eq("teacher_id", link.teacher_id).eq("grade", gc.grade).eq("class_no", gc.class_no).eq("number", number).maybeSingle();
  const st = found as Student | null;
  if (!st) {
    await log(admin, link.id, ip, false);
    return json(req, MSG.notFound, 403);
  }
  if (st.locked_at) return json(req, MSG.locked, 423);
  const needNickname = !st.nickname;
  const needPicture = level === "picture" && !st.secret_hash;

  if (b.action === "start") {
    if (needNickname || needPicture) {
      return json(req, { ok: true, need: "setup", nickname: needNickname, picture: needPicture, nicknames: needNickname ? await suggestFor(admin, link.teacher_id, gc) : [], student: pub(st) });
    }
    if (level === "picture") return json(req, { ok: true, need: "picture", student: pub(st) });
    return issue(st, "none");
  }

  if (b.action === "setup") {
    if (!needNickname && !needPicture) return json(req, { error: "already_set", message: "이미 정해 둔 번호예요. 비밀 그림으로 들어와 주세요." }, 409);
    const patch: Record<string, unknown> = {};
    if (needNickname) {
      const { adjs, nouns } = await nicknameWords(admin);
      if (!isListedNickname(adjs, nouns, b.nickname)) return json(req, { error: "bad_nickname", message: "보기에서 별명을 골라 주세요." }, 400);
      patch.nickname = b.nickname;
    }
    if (needPicture) {
      const secret = parseSecret(b.secret);
      if (!secret) return json(req, { error: "bad_secret", message: "서로 다른 그림 2개를 골라 주세요." }, 400);
      patch.secret_hash = await secretMac(key, st.id, secret);
    }
    // 아직 아무도 정하지 않았을 때만(친구와 동시에 정하면 먼저 한 쪽만)
    let q = admin.from("students").update(patch).eq("id", st.id).is("locked_at", null);
    if (needNickname) q = q.is("nickname", null);
    if (needPicture) q = q.is("secret_hash", null);
    const { data: saved, error } = await q.select("id, grade, class_no, number, nickname");
    if (error?.code === "23505") return json(req, { error: "nickname_taken", message: "방금 친구가 고른 별명이에요. 다른 별명을 골라 주세요.", nicknames: await suggestFor(admin, link.teacher_id, gc) }, 409);
    if (error) return json(req, MSG.server, 500);
    if (!saved?.length) return json(req, { error: "already_set", message: "이 번호는 방금 다른 기기에서 정했어요. 내 번호가 맞는지 확인하고, 아니면 선생님께 말해 주세요." }, 409);
    return issue(saved[0], level);
  }

  // ── enter: 비밀 그림 확인 ──
  if (needNickname || needPicture) return json(req, { error: "need_setup", message: "처음 들어왔어요. 별명과 비밀 그림을 먼저 정해 주세요." }, 409);
  if (level === "none") return issue(st, "none");
  const secret = parseSecret(b.secret);
  if (!secret) return json(req, { error: "bad_secret", message: "비밀 그림 2개를 순서대로 눌러 주세요." }, 400);
  if (safeEqual(await secretMac(key, st.id, secret), st.secret_hash!)) {
    if (st.secret_fails) await admin.from("students").update({ secret_fails: 0 }).eq("id", st.id);
    return issue(st, "picture");
  }
  const fails = Math.min(st.secret_fails + 1, MAX_SECRET_FAILS);
  await admin.from("students").update({ secret_fails: fails, locked_at: fails >= MAX_SECRET_FAILS ? new Date().toISOString() : null }).eq("id", st.id);
  await log(admin, link.id, ip, false);
  if (fails >= MAX_SECRET_FAILS) return json(req, MSG.locked, 423);
  const left = MAX_SECRET_FAILS - fails;
  return json(req, { error: "wrong_secret", left, message: `비밀 그림이 맞지 않아요. ${left}번 더 틀리면 잠겨요.` }, 403);
});

