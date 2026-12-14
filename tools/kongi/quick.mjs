// 할 일 콩이 "직접 넣기" 읽기 코드(한 줄 글에서 날짜·시각·장소·중요도를 찾고 이름을 다듬는다).
// 콩이(tools/kongi/kongi.js)에 있던 readQuick·cleanTitle·spokenTail·readPri·findPlace 를 그대로 옮긴 공통 판.
// 쓰는 곳: 쌤허브 앱 "콩이 메모"(apps/kongi-memo, 빌드 때 /kongi-memo/js/quick.mjs 로 복사).
// PC 콩이(kongi.js)는 ② 콩이 세션에서 이 파일을 함께 쓰도록 바꾼다. 고칠 때는 이 파일을 원본으로 하고 test-quick.mjs 를 돌린다.
// 서버로 보내지 않고 기기 안에서만 처리한다.
import { findDeadlines } from "./deadline.mjs";

const WDN = "일월화수목금토";
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => { const x = day0(d); x.setDate(x.getDate() + n); return x; };
function nextWeekday(today, wd, weekOffset) {
  const t = day0(today);
  if (weekOffset == null) return addDays(t, (wd - t.getDay() + 7) % 7);
  const monday = addDays(t, -((t.getDay() + 6) % 7));
  return addDays(monday, weekOffset * 7 + ((wd + 6) % 7));
}

const PLACE_WORD = /(?:(?:본관|별관|신관|후관|[0-9]+층)\s?)?(?:[가-힣A-Za-z0-9]{0,8}(?:실|관|강당|운동장|교실|도서관|체육관|연수원|교육청|센터|홀|본관|별관|청사)|[0-9]+층)/;
export function findPlace(text) {
  const s = String(text || "");
  let m = s.match(/장\s*소\s*[:：]\s*([^\n,·]{1,24})/); if (m) return m[1].trim().replace(/[.。]$/, "");
  m = s.match(new RegExp("(" + PLACE_WORD.source + ")\\s*(?:에서|으로|로|에)?(?=[\\s,.)]|$)")); if (m && !/교무실로|보내|제출/.test(s.slice(m.index, m.index + m[0].length + 4))) return m[1].trim();
  return "";
}
// 제출처(받는 사람)(수정 90): "제출 이은진 부장", "교무부장님께 제출" → 이름·직함은 제출처로, 할 일 이름에서는 뺀다
const WHO = "(?:[가-힣]{2,4}\\s?)?[가-힣]{0,5}?(?:부장|선생님|선생|쌤|교감|교장|주무관|실무사|실장|팀장|계장|담당자|담당|장학사)님?";
export const isPerson = (place) => new RegExp("^" + WHO + "$").test(String(place || "").trim());
export const toWho = (place) => (/님$/.test(place) ? "께" : isPerson(place) ? "에게" : "에");   // "이은진 부장에게", "교감님께", "교무실에"
export function findRecipient(text) {
  const s = String(text || "");
  let m = s.match(new RegExp("(제출|회신|보고|전달)\\s+(" + WHO + ")(?=[\\s,.]|$)"));
  if (m) return { who: m[2].trim(), cut: m[2] };
  m = s.match(new RegExp("(^|\\s)(" + WHO + ")\\s*(?:에게|께|한테)(?=\\s|$)"));
  if (m && /제출|회신|보고|전달|보내|드리|드려|내기|내요|내세요/.test(s)) return { who: m[2].replace(/\s+$/, ""), cut: m[0].slice(m[1].length) };
  return null;
}
export const halfDay = (text) => { const m = String(text || "").match(/(오전|오후)(?!\s*[0-9])/); return m ? m[1] : ""; };
// 직접 넣기: 적은 글에서 날짜·시각·장소를 찾는다(쪽지 분석과 같은 규칙 + 짧은 말 "16일", "내일", "다음 주 화")
export function readQuick(text, today = new Date()) {
  const s = String(text || ""); const rcp = findRecipient(s), out = { date: "", time: "", place: rcp ? rcp.who : findPlace(s), hint: "", cut: [] };
  const c = findDeadlines(s, today).sort((a, b) => b.score - a.score)[0];
  if (c) { out.date = c.date; out.time = c.time || ""; out.cut.push(c.match); }
  else {
    const t0 = day0(today); let m;
    // 기간 말(수정 57): "이번 주 안에" → 이번 주 금요일, "이번 달 안에·12월 중에" → 그달 마지막 날, "중순" → 20일, "초" → 10일
    if ((m = s.match(/(이번|다음|금)\s*주\s*(?:안에|안|중에|중|내에|내|까지)/))) { out.date = ymd(nextWeekday(t0, 5, m[1] === "다음" ? 1 : 0)); out.cut.push(m[0]); }
    else if ((m = s.match(/(?:(?:이번|이)\s*달|금월)\s*(?:안에|안|중에|중|내에|내|까지|말까지|말)/))) { out.date = ymd(new Date(t0.getFullYear(), t0.getMonth() + 1, 0)); out.cut.push(m[0]); }
    else if ((m = s.match(/([0-9]{1,2})\s*월\s*(중순|초순|초|말|중|안)(?:에|까지)?/))) {
      const mo = +m[1] - 1; let y = t0.getFullYear(); if (mo < t0.getMonth()) y++;
      const d = /중순/.test(m[2]) ? 20 : /초/.test(m[2]) ? 10 : new Date(y, mo + 1, 0).getDate();
      if (mo >= 0 && mo < 12) { out.date = ymd(new Date(y, mo, d)); out.cut.push(m[0]); }
    }
    else if ((m = s.match(/(오늘|내일|모레)/))) { out.date = ymd(addDays(t0, { 오늘: 0, 내일: 1, 모레: 2 }[m[1]])); out.cut.push(m[0]); }
    else if ((m = s.match(/(이번|다음)\s*주\s*([월화수목금토일])(?:요일)?/))) { out.date = ymd(nextWeekday(t0, WDN.indexOf(m[2]), m[1] === "다음" ? 1 : 0)); out.cut.push(m[0]); }
    else if ((m = s.match(/(?:([0-9]{1,2})\s*월\s*)?([0-9]{1,2})\s*일(?:\s*\(?[월화수목금토일](?:요일)?\)?)?/))) {
      const d = +m[2]; let y = t0.getFullYear(), mo = m[1] ? +m[1] - 1 : t0.getMonth();
      let x = new Date(y, mo, d); if (x < t0 && !m[1]) x = new Date(y, mo + 1, d); if (x < t0 && m[1]) x = new Date(y + 1, mo, d);
      if (x.getDate() === d) { out.date = ymd(x); out.cut.push(m[0]); }
    }
  }
  if (!out.time) {
    const m = s.match(/(오전|오후)?\s*([0-9]{1,2})\s*(?:시\s*(?:([0-9]{1,2})\s*분|반)?|:\s*([0-9]{2}))/);
    if (m && !/일|월/.test(s.slice(m.index + m[0].length, m.index + m[0].length + 1))) {
      let h = +m[2]; const mi = m[3] ? +m[3] : m[4] ? +m[4] : /반/.test(m[0]) ? 30 : 0;
      if (m[1] === "오후" && h < 12) h += 12; if (!m[1] && h >= 1 && h <= 6) h += 12;
      if (h < 24 && mi < 60) { out.time = String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0"); out.cut.push(m[0]); }
    }
  } else { const m = s.match(/(오전|오후)?\s*[0-9]{1,2}\s*(?:시\s*(?:[0-9]{1,2}\s*분|반)?|:\s*[0-9]{2})/); if (m) out.cut.push(m[0]); }
  if (!out.time) out.hint = halfDay(s);
  if (out.hint) out.cut.push(out.hint);
  if (out.place) out.cut.push(rcp ? rcp.cut : out.place);
  return out;
}
export function cleanTitle(text, cut) {
  let s = " " + String(text || "") + " ";
  for (const w of cut.filter(Boolean).sort((a, b) => b.length - a.length)) s = s.replace(w, " ");
  s = s.replace(/장\s*소\s*[:：]/g, " ").replace(/[.。!?！？~]+(?=\s)/g, " ").replace(/\s*(?:에서|까지|에)(?=\s)/g, " ").replace(/\s+/g, " ").trim();
  s = spokenTail(s);
  return s.length >= 2 ? s : String(text || "").trim();
}
export function spokenTail(s) {
  const t0 = s;
  s = s.replace(/\s*(?:좀\s*)?(?:해|하여)?\s*(?:주세요|주시기\s*바랍니다|주십시오|주시면\s*(?:됩니다|돼요)|줘요|줘)$/, "");
  s = s.replace(/\s*(?:부탁\s*(?:드립니다|드려요|드림|해요|합니다|함)|바랍니다|하세요|합니다|해요|하기로\s*(?:함|했어요|했음)|해야\s*(?:함|해|합니다|돼|됨|된다))$/, "");
  s = s.replace(/^(.*?\S{2,}?)(?:이|가)?\s+(?:있습니다|있어요|있음|있대요|있다|예정입니다|예정이에요|예정임|예정)$/, "$1");
  s = s.replace(/(\S)(?:입니다|이에요|예요)$/, "$1");
  s = s.replace(/(\S{2,})(?:을|를)\s+(\S+)$/, "$1 $2");
  s = s.replace(/(?:^|\s)(?:에서|에|까지|부터|은|는|이|가|을|를|로|으로|에게)(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
  return s.length >= 2 ? s : t0;
}
export function readPri(text) {
  let s = String(text || "").trim(), pri = 0, m;
  const word = "(매우|아주|정말|엄청)?\\s*중요(?:함|해요|합니다|해|한\\s*일)?";
  if ((m = s.match(new RegExp("^" + word + "[\\s,:.!·]+")))) { pri = m[1] ? 2 : 1; s = s.slice(m[0].length); }
  else if ((m = s.match(new RegExp("[\\s,·]+" + word + "[.!]*$")))) { pri = m[1] ? 2 : 1; s = s.slice(0, m.index); }
  return { pri, text: s.trim() };
}

/** 한 줄 → 할 일(콩이 직접 넣기와 같은 규칙): { title, due, time, place, pri } */
export function quickTodo(text, today = new Date()) {
  const pr = readPri(text);
  const f = readQuick(pr.text, today);
  return { title: cleanTitle(pr.text, f.cut), due: f.date || null, time: (f.date && f.time) || null, place: f.place || null, pri: pr.pri || null, hint: f.hint || "" };
}
