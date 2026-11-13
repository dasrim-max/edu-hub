// 인증 메일 발송 (Resend API). 비밀 값은 Edge Functions 비밀(RESEND_API_KEY, MAIL_FROM)에서만 읽는다.
// 코드는 메일 본문에만 넣고 로그·응답에는 절대 남기지 않는다.
export async function sendVerificationMail(to: string, code: string): Promise<void> {
  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("MAIL_FROM"); // 예: 교사 인증 <noreply@도메인>
  if (!key || !from) throw new Error("mail_not_configured");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "[교사 인증] 인증코드 안내",
      text: `교사 인증코드: ${code}\n\n10분 안에 입력해 주세요. 본인이 요청하지 않았다면 이 메일을 무시하세요.`,
      html:
        `<div style="font-family:sans-serif;font-size:16px"><p>교사 인증코드</p>` +
        `<p style="font-size:32px;letter-spacing:6px;font-weight:bold">${code}</p>` +
        `<p>10분 안에 입력해 주세요. 본인이 요청하지 않았다면 이 메일을 무시하세요.</p></div>`,
    }),
  });
  if (!res.ok) throw new Error(`mail_send_failed:${res.status}`);
}
