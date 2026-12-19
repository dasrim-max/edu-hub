// 쌤허브 공통 모둠 이름(순수 함수, 화면·서버·시험 함께): 교사가 학생들 희망을 받아 넣거나 자동으로 정한다.
// "햇살" → 화면에는 "햇살 모둠", 이름이 없으면 "1모둠". (섬피스 바다모험 names.js 를 옮김, 2026-12-19)
//   import { teamName, fillNames, cleanName, AUTO_NAMES, NAME_MAX } from "/shared/teams.js";
//   const names = fillNames(입력한 이름 목록, 모둠 수);   // 빈 칸·겹치는 이름은 자동 이름으로
//   teamName(names, 0)  → "햇살 모둠"
// 모둠 이름은 교사·학생이 넣은 글이므로 화면에는 textContent 로만 넣는다.

/** 이름이 없을 때: 0 → "1모둠" */
export const groupName = (t) => `${t + 1}모둠`;

/** 자동 이름(겹치지 않게 섞어서 씀). 앱이 자기 주제에 맞는 목록을 fillNames 의 pool 로 넘겨도 된다 */
export const AUTO_NAMES = ["햇살", "파도", "고래", "별빛", "무지개", "바람", "구름", "산호", "돌고래", "등대"];
export const NAME_MAX = 6;

/** 이름 하나 다듬기: 빈칸 정리·끝의 "모둠" 빼고 6글자까지 */
export const cleanName = (x) => String(x ?? "").replace(/\s+/g, " ").trim().replace(/\s*모둠$/, "").trim().slice(0, NAME_MAX);

/** 모둠 수만큼 이름 목록(빈 칸·겹치는 이름은 자동 이름으로 채움). pool = 자동 이름 목록(기본 AUTO_NAMES) */
export function fillNames(list, n, rnd = Math.random, pool = AUTO_NAMES) {
  const out = Array.from({ length: n }, (_, i) => cleanName(list?.[i]));
  const used = new Set();
  out.forEach((x, i) => { if (x && used.has(x)) out[i] = ""; else if (x) used.add(x); });
  const left = pool.map(cleanName).filter((x) => x && !used.has(x)).sort(() => rnd() - 0.5);
  return out.map((x, i) => x || left.shift() || `${i + 1}`);
}

/** 화면에 보이는 모둠 이름: "햇살 모둠"(숫자뿐이면 "3모둠", 이름이 없으면 "1모둠") */
export const teamName = (names, t) => {
  const x = cleanName(names?.[t]);
  return !x ? groupName(t) : /^\d+$/.test(x) ? `${x}모둠` : `${x} 모둠`;
};
