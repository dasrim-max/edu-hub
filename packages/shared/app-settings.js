// 앱 설정값(관리자가 앱마다 바꾸는 숫자, 2026-12-19 섬피스 요청·운영 교사 결정). 화면·서버 공통 순수 함수(서버 사본 _shared/app-settings.js — 같아야 함, quiz.test.mjs 가 확인).
// 칸의 이름·설명·범위·기본값은 앱이 정해 여기(포털)에 적는다(앱 세션은 "포털에 요청할 것"으로). 값은 DB apps.settings(jsonb)에, 관리자 화면 "앱 설정"에서 고친다.
//   서버: import { appSettings } from "../_shared/app-settings-db.ts";  const s = await appSettings(admin, "islands");  // { wrong_base_num: 8, ... }(없으면 기본값)
//   순수: settingsOf(slug, 저장값) → 기본값을 채우고 범위 안으로, cleanSettings(slug, 입력) → { ok, value, errors }(범위 밖은 저장하지 않음)

/** 앱별 설정 칸. key: 영문·숫자·_ , 값은 숫자만(min·max·step) */
export const APP_SETTINGS = {
  islands: {
    note: "쉬는 시간 = 기준 시간(학생이 맞힌 문제 평균, 처음엔 기본 시간) × 비율 − 생각한 시간, 2초~최대",
    fields: [
      { key: "wrong_base_num", label: "오답 쉬기 · 숫자 답 기본 시간(초)", def: 8, min: 2, max: 60, step: 1 },
      { key: "wrong_base_choice", label: "오답 쉬기 · 고르기 문제 기본 시간(초)", def: 10, min: 2, max: 60, step: 1 },
      { key: "wrong_rate_num", label: "오답 쉬기 · 숫자 답 비율", def: 0.5, min: 0, max: 2, step: 0.1 },
      { key: "wrong_rate_choice", label: "오답 쉬기 · 고르기 문제 비율", def: 1.0, min: 0, max: 2, step: 0.1 },
      { key: "wrong_max", label: "오답 쉬기 · 최대(초)", def: 15, min: 2, max: 60, step: 1 },
    ],
  },
};

const fieldsOf = (slug) => APP_SETTINGS[slug]?.fields || [];
const inRange = (f, v) => typeof v === "number" && Number.isFinite(v) && v >= f.min && v <= f.max;

/** 저장값 → 쓸 값(모든 칸, 없거나 범위 밖이면 기본값). 정해지지 않은 키는 버린다 */
export function settingsOf(slug, stored) {
  const src = stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  const out = {};
  for (const f of fieldsOf(slug)) out[f.key] = inRange(f, src[f.key]) ? src[f.key] : f.def;
  return out;
}

/** 관리자 입력 → 저장할 값. 빈 칸(null·"")은 저장하지 않음(= 기본값). 범위 밖·숫자 아님은 errors 에 → ok false */
export function cleanSettings(slug, input) {
  const value = {}, errors = [];
  for (const f of fieldsOf(slug)) {
    const raw = input?.[f.key];
    if (raw == null || raw === "") continue;
    const v = typeof raw === "number" ? raw : Number(String(raw).trim());
    if (!inRange(f, v)) { errors.push({ key: f.key, msg: `${f.label}: ${f.min}~${f.max} 사이 숫자로 넣어 주세요` }); continue; }
    value[f.key] = v;
  }
  return { ok: errors.length === 0, value, errors };
}
