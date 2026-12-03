// 교사 인증코드 발송: 로그인한 사용자가 메일 주소(공무원·학교 / 구글 / 일반 메일)를 보내면 6자리 코드를 메일로 보낸다. 허용 종류: 관리자 화면 설정(DB portal_settings) > 서버 비밀 ENABLED_MAIL_KINDS > 기본(공무원·학교 메일만).
import { adminClient, codeMac, hmacKey, json, preflight, requireUser } from "../_shared/common.ts";
import { checkTeacherEmail, kindsHint, parseAllowedDomains, resolveEnabledKinds } from "../_shared/email.ts";
import { generateCode } from "../_shared/code.ts";
import { sendVerificationMail } from "../_shared/mail.ts";

const CODE_TTL_MS = 10 * 60 * 1000;
const MIN_INTERVAL_MS = 60 * 1000; // 같은 계정 재발송 최소 간격
const MAX_PER_HOUR = 5;            // 계정별·주소별 시간당 발송 한도

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return json(req, { error: "unauthorized", message: "로그인이 필요합니다." }, 401);

  let body: { email?: unknown };
  try { body = await req.json(); } catch { return json(req, { error: "bad_request" }, 400); }

  // 관리자 화면에서 저장한 메일 종류(없거나 읽지 못하면 서버 비밀 → 기본(공무원·학교 메일만)으로 이어진다)
  const { data: setting } = await admin.from("portal_settings").select("value").eq("key", "teacher_mail_kinds").maybeSingle();
  const kinds = resolveEnabledKinds(setting?.value, Deno.env.get("ENABLED_MAIL_KINDS"));
  const check = checkTeacherEmail(String(body?.email ?? ""), parseAllowedDomains(Deno.env.get("ALLOWED_EMAIL_DOMAINS")), kinds);
  if (!check.ok) {
    const message = check.reason === "kind"
      ? `이 종류의 메일은 지금 교사 인증에 쓸 수 없습니다. ${kindsHint(kinds)}`
      : check.reason === "plus"
      ? "'+'가 들어간 별칭 주소는 사용할 수 없습니다. 실제 메일 주소를 입력해 주세요."
      : "메일 주소 형식을 확인해 주세요.";
    return json(req, { error: check.reason === "kind" ? "invalid_email_kind" : `invalid_email_${check.reason}`, message }, 400);
  }
  const email = check.email;

  const { data: profile } = await admin.from("profiles").select("teacher_status").eq("id", user.id).maybeSingle();
  if (!profile) return json(req, { error: "no_profile", message: "계정 정보를 찾을 수 없습니다. 다시 로그인해 주세요." }, 409);
  if (profile.teacher_status === "suspended") return json(req, { error: "suspended", message: "사용이 정지된 계정입니다." }, 403);
  if (profile.teacher_status === "verified") return json(req, { error: "already_verified", message: "이미 인증된 계정입니다." }, 409);

  // 한 주소 = 한 교사 계정
  const { data: owner } = await admin.from("teacher_emails").select("user_id").eq("email", email).maybeSingle();
  if (owner && owner.user_id !== user.id) {
    return json(req, { error: "email_taken", message: "이미 다른 계정에 연결된 주소입니다. 기존 계정으로 로그인해 주세요." }, 409);
  }

  // 발송 횟수 제한 (계정별·주소별)
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { data: recent } = await admin.from("email_codes").select("created_at")
    .eq("user_id", user.id).order("created_at", { ascending: false }).limit(1);
  if (recent?.[0] && Date.now() - new Date(recent[0].created_at).getTime() < MIN_INTERVAL_MS) {
    return json(req, { error: "too_soon", message: "잠시 후 다시 요청해 주세요.", retry_after: 60 }, 429);
  }
  const { count: byUser } = await admin.from("email_codes").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).gte("created_at", since);
  const { count: byEmail } = await admin.from("email_codes").select("id", { count: "exact", head: true })
    .eq("email", email).gte("created_at", since);
  if ((byUser ?? 0) >= MAX_PER_HOUR || (byEmail ?? 0) >= MAX_PER_HOUR) {
    return json(req, { error: "rate_limited", message: "인증코드 요청이 너무 많습니다. 1시간 뒤 다시 시도해 주세요." }, 429);
  }

  // 이전 미사용 코드는 모두 무효화하고 새 코드를 만든다 (코드는 해시만 저장)
  await admin.from("email_codes").update({ used_at: new Date().toISOString() }).eq("user_id", user.id).is("used_at", null);
  const code = generateCode();
  const mac = await codeMac(await hmacKey(), user.id, email, code);
  const { data: row, error: insErr } = await admin.from("email_codes").insert({
    user_id: user.id, email, code_hmac: mac, expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
  }).select("id").single();
  if (insErr || !row) return json(req, { error: "server_error", message: "잠시 후 다시 시도해 주세요." }, 500);

  try {
    await sendVerificationMail(email, code);
  } catch (e) {
    await admin.from("email_codes").delete().eq("id", row.id);
    console.error("verification mail failed:", (e as Error).message); // 코드·주소는 기록하지 않는다
    return json(req, { error: "mail_failed", message: "인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요." }, 502);
  }
  return json(req, { ok: true, expires_in: CODE_TTL_MS / 1000, resend_after: MIN_INTERVAL_MS / 1000 });
});
