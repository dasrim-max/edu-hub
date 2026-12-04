// Edge Functions 공통: 관리자 클라이언트, 로그인 사용자 확인, CORS, JSON 응답
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { codeMac, hmacHex } from "./code.ts";

/** 서버 전용 비밀 키(RLS 우회). 새 secret 키가 있으면 우선 사용하고, 없으면 기존 service_role 키 */
export function secretKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const k = JSON.parse(raw)["default"];
      if (k) return k;
    } catch (_) { /* 아래 기존 키 사용 */ }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** 인증코드 해시 키. 별도 비밀(CODE_HMAC_SECRET)이 없으면 서버 키에서 파생해 쓴다(키는 어디에도 저장·출력하지 않음) */
let cachedHmacKey: Promise<string> | null = null;
export function hmacKey(): Promise<string> {
  const explicit = Deno.env.get("CODE_HMAC_SECRET");
  if (explicit) return Promise.resolve(explicit);
  cachedHmacKey ??= hmacHex(secretKey(), "edu-hub:teacher-code-key:v1");
  return cachedHmacKey;
}
export { codeMac };

/** Authorization: Bearer <로그인 세션 JWT> 를 Supabase Auth로 검증한다. 익명 로그인은 거부 */
export async function requireUser(req: Request, admin: SupabaseClient): Promise<{ id: string } | null> {
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer (.+)$/i);
  if (!m) return null;
  const { data, error } = await admin.auth.getUser(m[1]);
  if (error || !data.user || data.user.is_anonymous) return null;
  return { id: data.user.id };
}

const DEFAULT_ORIGINS = ["https://edu-hub-dev.netlify.app", "http://localhost:5173", "http://localhost:8888"];

/** 쌤허브 Cloudflare Pages 프로젝트의 미리보기 주소(브랜치·배포마다 생김: https://<이름>.edu-hub-e3o.pages.dev). 이 프로젝트에 올릴 수 있는 사람만 만든다 */
export const isPreviewOrigin = (o: string) => /^https:\/\/[a-z0-9-]{1,63}\.edu-hub-e3o\.pages\.dev$/.test(o);

export function corsFor(req: Request): Record<string, string> {
  const configured = (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const list = configured.length ? configured : DEFAULT_ORIGINS;
  const origin = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": list.includes(origin) || isPreviewOrigin(origin) ? origin : list[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsFor(req), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export function preflight(req: Request): Response | null {
  return req.method === "OPTIONS" ? new Response("ok", { headers: corsFor(req) }) : null;
}
