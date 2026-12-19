// 쌤허브 문제 문구(가벼운 순수 함수, import 없음): 학생 화면은 문제를 만들거나 채점하지 않으므로 quiz.js 대신 이 파일만 쓴다.
// (2026-12-19 섬피스 요청: quiz.js 는 문제 만들기 파일 전체(약 25만 바이트)를 끌고 와 저사양 태블릿에서 느림)
//   학생 화면: import { questionText, plainText } from "/shared/quiz-text.js";
//   quiz.js 도 같은 함수를 다시 내보내므로 교사 화면·서버는 바꿀 것이 없다. 서버 사본: supabase/functions/_shared/quiz-text.js(똑같아야 함)

/** 학생에게 보여 줄 문구: 식이면 "7 + 8 = ?", 문장("…인가요?")·빈칸("3 : 4 = □ : 20")이면 그대로.
 *  makeQuestion 이 돌려주는 q.s 와 같다(옛 문제 { t, a } 에도 쓸 수 있게 따로 둠) */
export function questionText(q) {
  const t = String(q?.t ?? "");
  // 식만 " = ?" 를 붙인다. 빈칸(□)·물음(…인가요?)·시킴(…나타내세요)·"(원주율 3.14)"처럼 물음 뒤에 덧붙인 말이 있는 문장은 그대로.
  return t.includes("□") || t.includes("?") || /요$/.test(t) ? t : `${t} = ?`;
}

/** 분수 표시 [2 5/12] 를 글자 "2 5/12" 로(문제 글자만 필요한 곳 — 화면은 quiz-answer.js 의 renderQuestion 이 쌓아 그림) */
export const plainText = (s) => String(s ?? "").replace(/\[(\d+ )?(\d+)\/(\d+)\]/g, (m, w, n, d) => `${w || ""}${n}/${d}`);
