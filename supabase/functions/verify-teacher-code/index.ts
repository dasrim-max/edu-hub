// 교사 인증코드 검증: 맞으면 서버가 계정을 '인증된 교사'로 바꾼다. 화면(클라이언트)은 이 상태를 직접 바꿀 수 없다.
import { adminClient, codeMac, hmacKey, json, preflight, requireUser } from "../_shared/common.ts";
import { safeEqual } from "../_shared/code.ts";

const MAX_ATTEMPTS = 5;

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return json(req, { error: "unauthorized", message: "로그인이 필요합니다." }, 401);

  let body: { code?: unknown };
  try { body = await req.json(); } catch { return json(req, { error: "bad_request" }, 400); }
  const code = String(body?.code ?? "").trim();
  if (!/^\d{6}$/.test(code)) return json(req, { error: "invalid_code_format", message: "6자리 숫자를 입력해 주세요." }, 400);

  const { data: profile } = await admin.from("profiles").select("teacher_status").eq("id", user.id).maybeSingle();
  if (!profile) return json(req, { error: "no_profile" }, 409);
  if (profile.teacher_status === "suspended") return json(req, { error: "suspended", message: "사용이 정지된 계정입니다." }, 403);
  if (profile.teacher_status === "verified") return json(req, { ok: true, already_verified: true });

  // 가장 최근의 미사용 코드
  const { data: rows } = await admin.from("email_codes")
    .select("id, email, code_hmac, expires_at, attempts")
    .eq("user_id", user.id).is("used_at", null).order("created_at", { ascending: false }).limit(1);
  const row = rows?.[0];
  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    return json(req, { error: "no_active_code", message: "유효한 인증코드가 없습니다. 코드를 다시 받아 주세요." }, 400);
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    await admin.from("email_codes").update({ used_at: new Date().toISOString() }).eq("id", row.id);
    return json(req, { error: "too_many_attempts", message: "오답이 너무 많아 코드가 무효화되었습니다. 코드를 다시 받아 주세요." }, 429);
  }

  // 시도 횟수를 먼저 올린다. 같은 값에서만 올라가므로 동시에 여러 번 추측해도 한 번에 한 번만 통과한다
  const { data: bumped } = await admin.from("email_codes").update({ attempts: row.attempts + 1 })
    .eq("id", row.id).eq("attempts", row.attempts).is("used_at", null).select("attempts").maybeSingle();
  if (!bumped) return json(req, { error: "busy", message: "잠시 후 다시 시도해 주세요." }, 429);

  const expected = await codeMac(await hmacKey(), user.id, row.email, code);
  if (!safeEqual(expected, row.code_hmac)) {
    const remaining = MAX_ATTEMPTS - bumped.attempts;
    if (remaining <= 0) await admin.from("email_codes").update({ used_at: new Date().toISOString() }).eq("id", row.id);
    return json(req, {
      error: "wrong_code", remaining: Math.max(remaining, 0),
      message: remaining > 0 ? `코드가 맞지 않습니다. (남은 시도 ${remaining}회)` : "오답이 너무 많아 코드가 무효화되었습니다. 코드를 다시 받아 주세요.",
    }, 400);
  }

  // 1회용: 사용 처리에 성공한 요청만 통과
  const { data: used } = await admin.from("email_codes").update({ used_at: new Date().toISOString() })
    .eq("id", row.id).is("used_at", null).select("id").maybeSingle();
  if (!used) return json(req, { error: "already_used", message: "이미 사용된 코드입니다." }, 409);

  const { data: result, error } = await admin.rpc("complete_teacher_verification", { p_user_id: user.id, p_email: row.email });
  if (error) return json(req, { error: "server_error", message: "잠시 후 다시 시도해 주세요." }, 500);
  if (result === "email_taken") return json(req, { error: "email_taken", message: "이미 다른 계정에 연결된 주소입니다." }, 409);
  if (result === "suspended") return json(req, { error: "suspended", message: "사용이 정지된 계정입니다." }, 403);
  if (result !== "ok") return json(req, { error: "server_error" }, 500);
  return json(req, { ok: true });
});
