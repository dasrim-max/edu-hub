// 앱 사용량 한도(설계: docs/앱-사용량-한도-설계.md). 앱이 직접 부르지 않는다: 공통 studentRequest·student-session·app-quota 가 쓴다.
//   usageHit(admin, slug, teacherId)  학생 서버 함수 호출을 한 번 세고 막을지(ok | quota | paused)
//   gateOf(admin, slug, teacherId)    세지 않고 지금 상태만
// 관리자가 지정한 교사(관리자는 늘)의 학생은 한도와 따로 세고 막지 않는다(teacherId = 그 학생의 선생님, 2026-12-19).
// DB 함수가 아직 없거나 잠깐 실패하면 "ok"(수업이 멈추지 않게, 세는 것만 빠짐).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type QuotaState = "ok" | "quota" | "paused" | "trial";

/** 막을 때 학생·체험판에 보낼 내용(모든 앱 같은 문구). reopen = 다시 쓸 수 있는 날 "2027-01-01" */
export function quotaBody(state: Exclude<QuotaState, "ok">, reopen?: string | null) {
  if (state === "paused") return { error: "app_paused", title: "지금은 쉬고 있어요", message: "관리자가 이 앱을 잠시 멈췄어요. 선생님께 확인해 주세요." };
  return { error: "app_quota", title: "이번 달 사용량을 다 썼어요", message: "다음 달 1일부터 다시 할 수 있어요.", reopen: reopen ?? null };
}
export const quotaStatus = (state: Exclude<QuotaState, "ok">) => (state === "paused" ? 503 : 429);

const okState = (v: unknown): QuotaState => (v === "quota" || v === "paused" || v === "trial" ? v : "ok");

export async function usageHit(admin: SupabaseClient, slug: string, teacherId?: string | null): Promise<QuotaState> {
  try {
    let { data, error } = await admin.rpc("app_usage_hit", teacherId ? { p_slug: slug, p_teacher: teacherId } : { p_slug: slug });
    if (error && teacherId) ({ data, error } = await admin.rpc("app_usage_hit", { p_slug: slug }));   // 한도 제외 DB 변경 전이면 옛 함수로
    return error ? "ok" : okState(data);
  } catch { return "ok"; }
}

export async function gateOf(admin: SupabaseClient, slug: string, teacherId?: string | null): Promise<{ state: QuotaState; reopen: string | null }> {
  try {
    let { data, error } = teacherId
      ? await admin.rpc("app_gate_for", { p_slug: slug, p_teacher: teacherId })
      : await admin.rpc("app_gate", { p_slug: slug });
    if (error && teacherId) ({ data, error } = await admin.rpc("app_gate", { p_slug: slug }));   // 한도 제외 DB 변경 전이면 옛 함수로
    if (error || !data) return { state: "ok", reopen: null };
    return { state: okState(data.state), reopen: typeof data.reopen === "string" ? data.reopen : null };
  } catch { return { state: "ok", reopen: null }; }
}
