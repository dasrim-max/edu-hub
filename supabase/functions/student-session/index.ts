// 학생 세션 확인·연장·로그아웃.
//   action "check"  : 세션이 유효한지. app_slug·content_id를 주면 같은 교사의 사용 가능한 링크가 있는 활동인지도 확인
//   action "touch"  : 남은 시간이 10분 미만이면 20분으로 연장(최대 4시간)
//   action "logout" : 세션 삭제
import { adminClient, hmacKey, json, preflight } from "../_shared/common.ts";
import { findSession, touchSession } from "../_shared/student-session.ts";
import { isSessionToken, tokenHash } from "../_shared/student.ts";

const isUuid = (v: unknown) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const isSlug = (v: unknown) => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v);

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(req, { error: "bad_request" }, 400); }
  const action = b?.action;
  if (action !== "check" && action !== "touch" && action !== "logout") return json(req, { error: "bad_request" }, 400);

  const admin = adminClient();
  const key = await hmacKey();

  if (action === "logout") {
    if (isSessionToken(b.session_token)) {
      await admin.from("student_sessions").delete().eq("token_hash", await tokenHash(key, b.session_token));
    }
    return json(req, { ok: true });
  }

  const s = await findSession(admin, key, b.session_token);
  if (!s) return json(req, { error: "session_expired", message: "입장 시간이 끝났어요. 다시 들어와 주세요." }, 401);

  if (action === "touch") {
    const expires_at = await touchSession(admin, s);
    return json(req, { ok: true, expires_at });
  }

  // check
  if (b.app_slug != null || b.content_id != null) {
    if (!isSlug(b.app_slug) || !isUuid(b.content_id)) return json(req, { error: "bad_request" }, 400);
    const { data: links } = await admin.from("share_links").select("id, expires_at")
      .eq("teacher_id", s.teacher_id).eq("app_slug", b.app_slug).eq("content_id", b.content_id).eq("is_active", true);
    const usable = (links ?? []).some((l) => !l.expires_at || new Date(l.expires_at).getTime() > Date.now());
    if (!usable) return json(req, { error: "not_allowed", message: "이 활동은 지금 참여할 수 없어요. 선생님께 확인해 주세요." }, 403);
  }
  return json(req, { ok: true, student: s.student, expires_at: s.expires_at });
});
