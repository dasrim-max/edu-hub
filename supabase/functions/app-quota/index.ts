// 앱 사용량 한도(설계: docs/앱-사용량-한도-설계.md) — 로그인 없이 부를 수 있는 공통 서버 함수.
//   action "trial": 체험판(로그인 없이 태블릿·전자칠판) 경기를 열 때 이번 달 체험판 몫에서 기기·분을 떼어 둔다.
//     { action: "trial", app_slug, devices(1~12), minutes(1~90) } → { ok: true } 또는 429/503 { error: "app_quota" | "app_paused", title, message }
//   화면은 /shared/quota.js 의 reserveTrial 로 부른다(앱이 직접 fetch 하지 않음).
// 남용 막기: 한 번에 기기 12대·90분까지, 같은 접속(IP)에서 1시간에 20번까지 — IP 는 이 서버 함수의 메모리에만 잠깐 두고 저장하지 않는다
// (개인정보처리방침의 수집 항목이 늘지 않게. 서버가 다시 뜨면 잊으므로 완벽하지 않지만, 잘못 써도 그 앱의 체험판 몫만 줄어든다).
import { adminClient, json, preflight } from "../_shared/common.ts";
import { quotaBody, quotaStatus } from "../_shared/quota.ts";

const isSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v);
const int = (v: unknown, lo: number, hi: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);
const TRIES_PER_HOUR = 20;
const tries = new Map<string, number[]>();   // 접속 → 최근 1시간 시도 시각(메모리만)
function tooMany(req: Request): boolean {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown", now = Date.now();
  const list = (tries.get(ip) || []).filter((t) => now - t < 3600_000);
  if (list.length >= TRIES_PER_HOUR) { tries.set(ip, list); return true; }
  list.push(now); tries.set(ip, list);
  if (tries.size > 5000) for (const [k, v] of tries) if (!v.some((t) => now - t < 3600_000)) tries.delete(k);
  return false;
}

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(req, { error: "bad_request" }, 400); }
  if (b?.action !== "trial") return json(req, { error: "bad_request" }, 400);
  const slug = b.app_slug, devices = int(b.devices, 1, 12), minutes = int(b.minutes, 1, 90);
  if (!isSlug(slug) || devices == null || minutes == null) return json(req, { error: "bad_request" }, 400);

  if (tooMany(req)) return json(req, { error: "too_many", message: "잠시 뒤에 다시 해 주세요." }, 429);
  const admin = adminClient();

  const { data, error } = await admin.rpc("app_trial_reserve", { p_slug: slug, p_devices: devices, p_minutes: minutes });
  if (error) return json(req, { ok: true, counted: false });   // 확인하지 못하면 열어 준다(운영 교사 결정: 수업이 멈추지 않게)
  if (data === "trial" || data === "paused") {
    const { data: g } = await admin.rpc("app_gate", { p_slug: slug });
    return json(req, quotaBody(data === "paused" ? "paused" : "quota", g?.reopen ?? null), quotaStatus(data === "paused" ? "paused" : "quota"));
  }
  return json(req, { ok: true });
});
