// 앱 스타일 목록(한 곳). 사이트 주소 /shared/app-styles.js
//   - 실제 모양은 packages/shared/ui/css/app-styles.css 의 [data-app-style="번호"] { --as-* } 묶음이다.
//   - 스타일을 더하거나 지울 때는 이 목록과 app-styles.css 두 곳만 고친다(DB 는 번호 형식만 확인한다).
//   - 지우기 전에 관리자 앱 등록 표에서 그 번호를 쓰는 앱이 없는지 확인한다(쓰는 앱은 기본 스타일로 돌아간다).
// 번호 형식: 영문 대문자 1글자(분류) + 숫자 1~2자리. Q 설문·퀴즈, B 보드·협업, G 게임. 새 분류 글자를 써도 된다.
export const APP_STYLES = [
  ["Q1", "퀴즈쇼"], ["Q2", "시험지"], ["Q3", "연습장"], ["Q4", "깔끔 모던"], ["Q5", "파스텔 노트"],
  ["B1", "스티커 메모"], ["B2", "칠판 아이디어"], ["B3", "코르크 게시판"], ["B4", "화이트보드 마커"], ["B5", "블루프린트"], ["B6", "종이 콜라주"],
  ["G1", "하늘 도트"], ["G2", "별밤"], ["G3", "정글 모험"], ["G4", "캔디 팝"], ["G5", "레트로 아케이드"], ["G6", "마법 학교"],
  ["G7", "우주 정거장"], ["G8", "바닷속"], ["G9", "운동회"],
];

/** 번호 형식(DB 규칙과 같다): 대문자 1글자 + 숫자 1~2자리 */
export const STYLE_CODE_RE = /^[A-Z][0-9]{1,2}$/;
const KNOWN = new Set(APP_STYLES.map(([c]) => c));
/** 목록에 있는 스타일 번호인지(지운 번호는 거짓 → 앱은 기본 스타일) */
export const isAppStyle = (code) => typeof code === "string" && KNOWN.has(code);
/** 번호 → 이름(없으면 "") */
export const appStyleName = (code) => (APP_STYLES.find(([c]) => c === code) || [, ""])[1];
