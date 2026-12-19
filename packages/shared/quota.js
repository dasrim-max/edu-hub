// 쌤허브 공통 앱 사용량 한도(설계: docs/앱-사용량-한도-설계.md, 2026-12-19). 관리자가 앱마다 한 달 한도를 정하고, 넘으면 그 앱의 학생 참여만 막는다.
// 앱이 할 일은 거의 없다:
//   - 정식판(학생): 공통이 알아서 센다. 막히면 initStudent·me.call 이 "이번 달 사용량을 다 썼어요" 화면으로 바꾼다.
//   - 교사: initHub 가 앱 위에 알림 띠를 띄운다(앱은 열림).
//   - 체험판(로그인 없이 태블릿·전자칠판으로 하는 경기)이 있는 앱만, 경기를 열 때 한 줄:
//       import { reserveTrial, showQuotaScreen } from "/shared/quota.js";
//       const r = await reserveTrial("islands", { devices: 6, minutes: 20 });
//       if (!r.ok) { showQuotaScreen(r, { root: 경기 화면 }); return; }   // 체험판 몫을 다 씀 / 멈춘 앱
//     인터넷이 안 되어 확인하지 못하면 ok(수업이 멈추지 않게).
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { h } from "./ui.js";

/** "2027-01-01" → "1월 1일" */
export function reopenLabel(reopen) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(reopen || ""));
  return m ? `${Number(m[1])}월 ${Number(m[2])}일` : "다음 달 1일";
}

/** 막힌 이유 { error: "app_quota" | "app_paused", title, message } 인지 */
export const isQuotaBlock = (d) => !!d && (d.error === "app_quota" || d.error === "app_paused");

/** 학생·체험판 막힘 화면(학생 화면 규칙: 글자 20px 이상, 한 화면에 하나). root 를 주지 않으면 화면 전체 */
export function showQuotaScreen(d = {}, { root } = {}) {
  const paused = d.error === "app_paused";
  const el = h("main", { class: "ss-quota", role: "status" },
    h("div", { class: "ss-quota__card" },
      h("div", { class: "ss-quota__ic", "aria-hidden": "true", text: paused ? "⏸" : "🌙" }),
      h("h1", { class: "ss-quota__title", text: d.title || (paused ? "지금은 쉬고 있어요" : "이번 달 사용량을 다 썼어요") }),
      h("p", { class: "ss-quota__text", text: paused ? (d.message || "관리자가 이 앱을 잠시 멈췄어요. 선생님께 확인해 주세요.")
        : `${reopenLabel(d.reopen)}부터 다시 할 수 있어요.` })));
  const host = root ? (typeof root === "string" ? document.querySelector(root) : root) : document.body;
  host.replaceChildren(el);
  return el;
}

/** 교사 화면 알림 띠(앱은 그대로 쓸 수 있음). state = "quota" | "paused" */
export function mountQuotaStrip({ state, reopen } = {}) {
  if (state !== "quota" && state !== "paused") return null;
  document.querySelector(".ss-quota-strip")?.remove();
  const el = h("div", { class: "ss-quota-strip", role: "status" },
    h("span", { "aria-hidden": "true", text: "⚠️" }),
    h("span", { text: state === "paused"
      ? "관리자가 이 앱을 잠시 멈춰 학생이 참여할 수 없어요. 지난 기록은 볼 수 있어요."
      : `이번 달 사용량 한도에 닿아 학생은 ${reopenLabel(reopen)}부터 참여할 수 있어요. 지난 기록은 볼 수 있어요.` }),
    h("button", { class: "ss-btn ss-btn--sm ss-btn--ghost", type: "button", "aria-label": "알림 닫기", text: "닫기", onclick: () => el.remove() }));
  document.body.prepend(el);
  return el;
}

/** 앱의 지금 상태 { state: "ok"|"quota"|"paused", reopen }. 실패하면 ok. sb 가 있으면 그 클라이언트로(교사), 없으면 로그인 없이 */
export async function appGate(appSlug, sb = null) {
  try {
    if (sb) { const { data, error } = await sb.rpc("app_gate", { p_slug: appSlug }); return error || !data ? { state: "ok" } : data; }
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/app_gate`, {
      method: "POST", headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_slug: appSlug }), signal: AbortSignal.timeout(8000),
    });
    return res.ok ? await res.json() : { state: "ok" };
  } catch { return { state: "ok" }; }
}

/**
 * 체험판 경기를 열 때 이번 달 체험판 몫에서 기기·분을 떼어 둔다(로그인 없이).
 * @returns {Promise<{ ok: true } | { ok: false, error: "app_quota"|"app_paused"|"too_many", title?: string, message: string, reopen?: string }>}
 */
export async function reserveTrial(appSlug, { devices = 1, minutes = 20 } = {}) {
  const dv = Math.min(12, Math.max(1, Math.round(devices) || 1)), mn = Math.min(90, Math.max(1, Math.round(minutes) || 1));
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/app-quota`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({ action: "trial", app_slug: appSlug, devices: dv, minutes: mn }), signal: AbortSignal.timeout(8000),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true };
    if (isQuotaBlock(d) || d.error === "too_many") return { ok: false, ...d };
    return { ok: true };   // 서버 오류 등: 열어 준다
  } catch { return { ok: true }; }   // 인터넷 문제: 열어 준다(운영 교사 결정)
}

// ── 관리자 화면 계산(순수 함수, 시험 가능) ─────────────────────────────
/** Supabase 요금제 한 달 한도(2026-12 기준, 바뀌면 여기만) */
export const PLAN_LIMITS = { free: { name: "무료", calls: 500_000, msgs: 2_000_000 }, pro: { name: "Pro", calls: 2_000_000, msgs: 5_000_000 } };
/** 체험판 1기기·분에 오가는 실시간 메시지(섬피스 기준) */
export const MSG_PER_DEVICE_MIN = 70;
/** 앱 한 줄 { quota_min, quota_rate, trial_share } → 정식판 서버 함수 한도·체험판 기기·분 한도(한도 없으면 0) */
export function quotaLimits(a) {
  if (!a || !a.quota_min) return { calls: 0, trial: 0 };
  return { calls: Math.floor(a.quota_min * (100 - a.trial_share) / 100 * a.quota_rate), trial: Math.floor(a.quota_min * a.trial_share / 100) };
}
/** 사용 비율 → "" | "warn"(80% 이상) | "over"(다 씀) */
export const quotaLevel = (used, limit) => (!limit ? "" : used >= limit ? "over" : used >= limit * 0.8 ? "warn" : "");
