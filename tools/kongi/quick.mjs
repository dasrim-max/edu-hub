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

const PLACE_WORD = /(?:(?:본관|별관|신관|후관|[0-9]+층)\s?)?(?:[가-힣A-Za-z0-9]{0,8}(?:실|관|강당|운동장|교실|도서관|체육관|연수원|교육청|센터|홀|본관|별관|청사)|[가-힣A-Za-z0-9]{1,8}(?:초등학교|중학교|고등학교|대학교)|[0-9]+층)/;   // 학교 이름("창성중학교") 장소로(2026-12-17)
// 쉼표로 나눈 칸 하나가 통째로 기관·학교 이름이면 장소(2026-12-17): "협의회, 1월 5일, 창성중학교·창성중·영재교육원·○○교육지원청"
const SITE_WORD = /[가-힣A-Za-z0-9]{1,10}(?:초등학교|중학교|고등학교|대학교|학교|교육원|교육지원청|지원청|연구원|연구소|문화원|회관|시청|구청|군청|도청|박물관|미술관|기념관|공원|호텔|수련원|야영장|초|중|고|역)/;
export function findPlace(text) {
  const s = String(text || "");
  let m = s.match(/장\s*소\s*[:：]\s*([^\n,·]{1,24})/); if (m) return m[1].trim().replace(/[.。]$/, "");
  // 수정 102: 따옴표 안(영상·작품 이름)은 장소로 읽지 않고, "흐르는 교실"·"행복한 교실"처럼 꾸미는 말 뒤 교실이나 번호 없는 "교실" 한 마디도 장소가 아님
  const q = s.replace(/「[^」]*」|『[^』]*』|"[^"]*"|“[^”]*”|'[^']*'|‘[^’]*’|《[^》]*》|<[^>]*>/g, (w) => "_".repeat(w.length));
  // 번호·층이 붙은 교실은 한 덩어리 장소: "2-1 교실", "2학년 1반 교실", "본관 2층 교실에서"
  let c = q.match(/(?:^|\s)((?:(?:본관|별관|신관|후관)\s*)?(?:[0-9]+층\s*)?(?:[0-9]+\s*(?:-|학년)\s*[0-9]+\s*반?\s*)?교실)(?=\s*(?:에서|으로|로|에)?(?:[\s,.)]|$))/);
  if (c && /[0-9]|관/.test(c[1])) return c[1].trim();
  const re = new RegExp("(" + PLACE_WORD.source + "(?:\\s+" + PLACE_WORD.source + ")*)\\s*(?:에서|으로|로|에)?(?=[\\s,.)]|$)", "g");   // 이어진 장소는 한 덩어리: "창성중학교 재능개발실"(2026-12-17)
  while ((m = re.exec(q))) {
    const w = m[1].trim(), tail = m[0].slice(m[1].length).trim();
    if (/교무실로|보내|제출/.test(q.slice(m.index, m.index + m[0].length + 4))) return "";
    if (/교실$/.test(w)) {
      const pre = w.slice(0, -2), before = q.slice(0, m.index);
      if (/(?:는|은|한|운|던|의|인|된|진|린|른)$/.test(pre)) continue;                      // "흐르는교실"
      if (!pre && /[가-힣](?:는|은|한|운|던|의|인|된|진|린|른)\s+$/.test(before)) continue;   // "흐르는 교실", "행복한 교실"
      if (!pre && !tail && !/(?:[0-9]+\s*[-학반층]\s*[0-9]*\s*반?|본관|별관|신관|후관)\s*$/.test(before)) continue;   // 그냥 "교실"(교실에서·2-1 교실은 장소)
    }
    return w;
  }
  return "";
}
// 제출처(수정 90·91): "제출 이은진 부장", "교무실로 제출", "이은진에게 회신", "제출장소 행정실", "교무부 제출해 주세요", "제출 이은진"
// → 받는 사람·곳은 제출처(place)로, 할 일 이름에서는 뺀다. 날짜·시각을 뺀 나머지 글에서 찾는다
// 이름 자리에 날짜 뒤 토씨가 끼지 않게(2026-12-14): "12월 15일까지 이은진부장" → 제출처 "이은진부장"("까지 이은진부장" 아님)
const WHO = "(?:(?!(?:까지|부터|에서|에게|한테|으로|께서|계획서|보고서|신청서|동의서|확인서|결과서|이수증|수료증|증명서|영수증|명단|명부|자료|서류|파일|사진|결과|양식|공문|예산안|예산|안내문|통지표|일람표|점검표|조사서)\\s)[가-힣]{2,4}\\s?)?[가-힣]{0,5}?(?:부장|선생님|선생|쌤|교감|교장|주무관|실무사|실장|팀장|계장|담당자|담당|장학사)님?";
const DEPT = "[가-힣A-Za-z0-9]{1,8}(?:부|과|팀|실|청|센터|위원회)";
const SEND = "(?:제출|회신|송부|보고|전달)";
// 내는 말 끝 다듬기(수정 96): "제출해 주세요·제출 바랍니다·제출하기·제출할 것·제출 요망" → "제출"
const ACT = "(?:제출|회신|송부|보고|전달|신청|등록|입력|작성)";
export function normVerb(text) {
  return String(text || "")
    .replace(/([가-힣A-Za-z0-9-]+?)(으로|로|에게|께|한테)\s*보내\s*(?:주세요|주시기\s*바랍니다|주십시오|주시면\s*(?:됩니다|돼요)|줘요|줘|기)(?![가-힣])/g, (w, a, j) => (NOT_TO.test(a) ? w : a + j + " 제출"))   // "2반으로 보내주세요" → "2반으로 제출"(2026-12-16)
    .replace(/보내\s*(?:주세요|주시기\s*바랍니다|주십시오|줘요|줘)(?![가-힣])/g, "보내기")
    .replace(new RegExp(ACT + "(?:\\s*(?:해|하여)\\s*(?:주세요|주시기\\s*바랍니다|주십시오|줘요|줘)|\\s*(?:부탁\\s*(?:드립니다|드려요|드림|해요|합니다|함)|바랍니다|바람|요망|하세요|해요|합니다|해야\\s*(?:함|해|합니다|됨))|하기|할\\s*것)(?![가-힣])", "g"), (w) => w.match(new RegExp(ACT))[0]);
}
const NOT_TO = /^(?:메일|이메일|메신저|업무메신저|쿨메신저|문서|파일|공문|종이|출력물|출력|한글|엑셀|pdf|사진|카톡|카카오톡|온라인|우편|직접|서면|구글폼|폼|나이스|에듀파인|양식|서류|자료|완료|하기|예정|요망|바람|바랍니다|필수|마감|기한|기간|기일|부탁|요청|여부|확인|준비|방법|대상|내용|현황|결과|계획|명단|명부|출석부|기록부|생활기록부|생기부|학적부|장부|건강기록부|일지|대장|후|전|및|건|함|요|까지|부터|에서|안에|안|내|내에|중|중에|오늘|내일|모레|오전|오후)$/i;
const okTo = (w) => !!w && !NOT_TO.test(w.trim());
export const isPerson = (place) => new RegExp("^" + WHO + "$").test(String(place || "").trim());
// "이은진 부장에게", "교감님께", "교무실에", 이름만이면 조사 없이
export const toWho = (place) => (/님$/.test(place) ? "께" : isPerson(place) ? "에게" : /(?:실|부|과|팀|청|처|센터|위원회|관|교|원|소|홀|층)$/.test(place) ? "에" : "");
export function findRecipient(text) {
  const s = String(text || ""); let m;
  const word = "(" + WHO + "|[가-힣A-Za-z0-9]{2,12})";
  // 1) 이름표: "제출처: 행정실", "제출장소 행정실", "내는 곳 교무실"
  if ((m = s.match(new RegExp("(?:제출\\s*처|제출\\s*장소|제출\\s*할\\s*곳|제출하는\\s*곳|내는\\s*곳)\\s*[:：]?\\s*" + word + "(?:으로|로|에게|께|에)?(?=[\\s,.·]|$)"))) && okTo(m[1])) return { who: m[1].trim(), cut: m[0] };
  // 2) 보내는 말 뒤: "제출 이은진 부장", "제출 교무실", 글 끝이면 이름만도 "제출 이은진"
  if ((m = s.match(new RegExp(SEND + "\\s+(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + ")(?:으로|로|에게|께|에)?(?=[\\s,.]|$)"))) && okTo(m[1])) return { who: m[1].trim(), cut: m[0].slice(m[0].indexOf(m[1])) };
  // 3) "○○에게·께·한테" + 보내는 말
  if ((m = s.match(new RegExp("(^|\\s)" + word + "\\s*(?:에게|께|한테)(?=\\s|$)"))) && okTo(m[2]) && /제출|회신|송부|보고|전달|보내|드리|드려|내기|내요|내세요|내 주세요|내주세요/.test(s)) return { who: m[2].trim(), cut: m[0].slice(m[1].length) };
  // 4) "○○(으)로 제출"
  if ((m = s.match(new RegExp("(^|\\s)" + word + "\\s*(?:으로|(?<!으)로)\\s*(?=" + SEND + "|보내|송부)"))) && okTo(m[2])) return { who: m[2].trim(), cut: m[0].slice(m[1].length).trim() };
  // 4-2) "연구부에 회신", "행정실에 제출"(수정 96: 사람·부서·장소 말일 때만 "에")
  if ((m = s.match(new RegExp("(^|\\s)(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + ")에\\s*(?=" + SEND + "|보내)"))) && okTo(m[2])) return { who: m[2].trim(), cut: m[0].slice(m[1].length).trim() };
  // 5) 바로 앞: "교무부 제출해 주세요", "이은진 부장 제출", "교무실 제출"
  if ((m = s.match(new RegExp("(^|\\s)(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + ")\\s*(?=" + SEND + ")"))) && okTo(m[2])) return { who: m[2].trim(), cut: m[2] };
  // 5-2) 글 끝이면 이름만도 "제출 이은진"(계획서·영수증 같은 내는 물건은 빼고 — 수정 96)
  if ((m = s.match(new RegExp(SEND + "\\s+([가-힣A-Za-z0-9]{2,12})(?:으로|로|에게|께|에)?\\s*[.!]*\\s*$"))) && okTo(m[1]) && !/(?:서|증|록|표|지|철|물|문|들)$/.test(m[1])) return { who: m[1], cut: m[0].slice(m[0].indexOf(m[1])).trim() };
  // 6) 글 끝의 사람·부서·장소 + 글 안에 내는 말: "제출 계획서 교무부"(수정 96)
  if (new RegExp(SEND).test(s) && (m = s.match(new RegExp("\\s(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + ")(?:으로|로|에게|께|에)?\\s*[.!]*\\s*$"))) && okTo(m[1])) return { who: m[1].trim(), cut: m[0].trim() };
  // 7) 직책이 붙은 사람 + 글 안에 내는 말: "연구부장님 계획서 제출"(수정 97)
  if (new RegExp(SEND).test(s) && (m = s.match(new RegExp("(^|\\s)(" + WHO + ")(?=\\s)"))) && okTo(m[2])) return { who: m[2].trim(), cut: m[2] };
  return null;
}
// 펼친 곳 한 줄: 제출처면 "제출처: 이은진 부장"(이름·장소만, -에게·-께·제출 같은 말은 붙이지 않음 — 수정 95), 아니면 ""
export function submitLine(place, title) {
  if (!place) return "";
  const act = /입력|제출|회신|등록|신청|작성|송부|보고|보내|전달/.test(String(title || ""));   // 이름 어디에든 내는 말이 있으면
  if (!isPerson(place) && !(act && !/회신$/.test(place))) return "";
  return `제출처: ${place}`;
}
export const halfDay = (text) => { const m = String(text || "").match(/(오전|오후)(?!\s*[0-9])/); return m ? m[1] : ""; };
// 직접 넣기: 적은 글에서 날짜·시각·장소를 찾는다(쪽지 분석과 같은 규칙 + 짧은 말 "16일", "내일", "다음 주 화")
// 직접 넣기 글 다듬기(2026-12-17 사용자: "영재협의회, 창성중. 270115 / 영재협의회. 창성중. 27.01.15. → 이름·장소·일정, 마침표도 쉼표처럼")
//  - 숫자 날짜: 270115·20270115 → 2027.1.15, 27115 → 2027.1.15, "27, 1, 15"·"27. 1. 15" → 2027.1.15
//  - 스페이스 두 번 이상도 칸 나누기
//  - 글자 뒤 마침표는 칸 나누기(쉼표와 같게): "영재협의회. 창성중." → "영재협의회, 창성중"
//  - 연도는 올해~2년 뒤만 날짜로(2026-12-17 점검): "21, 3, 5반"·"220315"(지난 해)는 적은 그대로
//  - 마침표는 한글·괄호 뒤, 또는 세 글자 이상 영어 낱말 뒤만: "Mr. Kim"·"e.g." 는 그대로
function normQuick(text, today) {
  let s = String(text || "");
  const now = (today instanceof Date ? today : new Date()).getFullYear();
  const Y = (y) => (y.length === 2 ? "20" + y : y);
  const ok = (y) => +Y(y) >= now && +Y(y) <= now + 2;
  s = s.replace(/(^|[^0-9])((?:20)?2[0-9])(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])(?![0-9])/g, (w, a, y, m, d) => (ok(y) ? `${a}${Y(y)}.${+m}.${+d}` : w));
  s = s.replace(/(^|[^0-9.\/:-])(2[0-9])([1-9])(0[1-9]|[12][0-9]|3[01])(?![0-9])/g, (w, a, y, m, d) => (ok(y) ? `${a}${Y(y)}.${m}.${+d}` : w));
  s = s.replace(/(^|[^0-9])((?:20)?2[0-9])\s*[.,]\s*(0?[1-9]|1[0-2])\s*[.,]\s*(0?[1-9]|[12][0-9]|3[01])(?![0-9])\.?/g, (w, a, y, m, d) => (ok(y) ? `${a}${Y(y)}.${+m}.${+d}` : w));
  s = s.replace(/(\S)[ \t\u3000]{2,}(?=\S)/g, "$1, ");   // 스페이스 두 번 이상도 칸 나누기(2026-12-17): "영재협의회  창성중  270115"
  const P = /(^|[^A-Za-z.])([가-힣)\]]|[A-Za-z]{3,})\s*\.+(?=\s*\S)/g;
  s = s.replace(P, "$1$2, ").replace(P, "$1$2, ").replace(/([가-힣)\]]|(?<![A-Za-z.])[A-Za-z]{3,})\s*\.+\s*$/, "$1");
  return s;
}
export function readQuick(text, today = new Date()) {
  const r = readQuick0(text, today);
  // 날짜 없이 시각만 적으면(2026-12-17 점검 "회의 3시  교무실"): 그 시각이 지나지 않았으면 오늘, 지났으면 내일
  if (r.time && !r.date) { const [h, m] = r.time.split(":").map(Number), t = new Date(today); const d = day0(today); if (t.getHours() * 60 + t.getMinutes() >= h * 60 + m) d.setDate(d.getDate() + 1); r.date = ymd(d); }
  r.cut.today = today;
  return r;
}
function readQuick0(text, today = new Date()) {
  text = normQuick(text, today);
  // 수정 103: 쉼표로 나눠 적으면 날짜·시각·장소·받는 사람만 있는 칸은 정보로, 나머지 칸은 그대로 이름으로(순서 상관없음)
  // 예: "2-1 음악이 흐르는 교실 방송, 내일 3시, 방송실" → 이름 "2-1 음악이 흐르는 교실 방송" · 내일 15:00 · 장소 방송실
  const segs = String(text || "").split(/[,，]/);
  if (segs.length > 1) {
    const field = (seg) => {
      const t = seg.trim(); if (!t) return null;
      const PL = "(?:" + PLACE_WORD.source + "|" + SITE_WORD.source + ")";
      // 칸이 통째로 장소 낱말 여러 개면 한 장소: "창성중학교 재능개발실", "본관 2층 시청각실"(2026-12-17)
      const many = t.match(new RegExp("^(" + PL + "(?:\\s+" + PL + ")+)\\s*(?:에서|으로|로|에)?$"));
      if (many) return { date: "", time: "", hint: "", place: many[1].trim(), cut: [t] };
      const who = t.match(new RegExp("^(" + WHO + "|" + DEPT + "|" + PLACE_WORD.source + "|" + SITE_WORD.source + ")\\s*(?:으로|로|에게|께|한테|에서|에)?$"));
      if (who && okTo(who[1]) && (who[1].trim().length >= 3 || isPerson(who[1]) || new RegExp("^(?:" + PLACE_WORD.source + "|" + SITE_WORD.source + ")$").test(who[1].trim()))) return { date: "", time: "", hint: "", place: who[1].trim(), cut: [t] };
      const r = readQuick1(t, today);
      let rest = t; for (const w of r.cut.filter(Boolean).sort((x, y) => y.length - x.length)) rest = rest.replace(w, " ");
      rest = rest.replace(/장\s*소\s*[:：]?|제출\s*처\s*[:：]?|(?:에서|까지|부터|에게|께|한테|으로|로|에)(?=\s|$)|[.。!~·:：\s]/g, "");
      return rest ? null : { ...r, cut: [t] };
    };
    const fs = segs.map(field);
    if (fs.some(Boolean)) {
      const out = { date: "", time: "", place: "", hint: "", cut: [] };
      segs.forEach((seg, i) => {
        const f = fs[i];
        if (f) { for (const k of ["date", "time", "place", "hint"]) if (!out[k] && f[k]) out[k] = f[k]; out.cut.push(seg.trim()); return; }
        if (!seg.trim()) return;
        const r = readQuick1(seg, today);   // 이름 칸: 날짜·시각만 꺼내고 장소·받는 사람은 그대로 둠
        if (r.date && !out.date) { out.date = r.date; if (r.time && !out.time) out.time = r.time; out.cut.push(...r.cut.filter((w) => w && w !== r.place)); }
        else if (r.time && !out.time) { out.time = r.time; out.cut.push(...r.cut.filter((w) => w && w !== r.place)); }
      });
      // 이름 칸이 둘 이상이면 첫 칸이 이름, 뒤 칸 중 장소·사람 낱말이 든 칸(이름이 "제출·회신…"이면 아무 칸이나)은 제출처·장소(2026-12-17)
      // 예: "보고서 제출하기, 행정실 바구니, 27.01.15" → 이름 "보고서 제출" · 제출처 "행정실 바구니" · 1/15
      const names = segs.map((seg, i) => (fs[i] || !seg.trim() ? null : seg.trim())).filter(Boolean);
      if (!out.place && names.length >= 2 && !/^[0-9\s\-~·학년반]+$/.test(names[0])) {   // "2-1, 2-2 반 시험지 배부"는 한 이름(2026-12-17 점검)
        const act = new RegExp(ACT + "|보내").test(names[0]);
        const spot = new RegExp("(?:^|\\s)(?:" + PLACE_WORD.source + "|" + SITE_WORD.source + "|" + WHO + "|" + DEPT + ")(?=\\s|$)");
        for (const n of names.slice(1)) {
          const c = n.replace(/\s*(?:으로|로|에게|께|한테|에서|에)$/, "").trim();
          if (c.length > 20 || c.split(/\s+/).length > 4 || readQuick1(n, today).date || NOT_TO.test(c)) continue;   // "메일·이메일로"는 방법이라 이름에 둠(2026-12-17 점검)
          if (act || spot.test(c)) { out.place = c; out.cut.push(n); break; }
        }
      }
      if (out.time) out.hint = "";
      out.cut.exact = true;   // 쉼표로 나눠 직접 적은 이름은 줄이지 않는다(cleanTitle, 2026-12-17)
      return out;
    }
  }
  return readQuick1(text, today);
}
function readQuick1(text, today = new Date()) {
  const s = normVerb(text); const out = { date: "", time: "", place: "", hint: "", cut: [] };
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
    const m = s.match(/(오전|오후)?\s*([0-9]{1,2})\s*(?:시(?![간수기험각])\s*(?:([0-9]{1,2})\s*분|반)?|:\s*([0-9]{2}))/);
    if (m && !/일|월/.test(s.slice(m.index + m[0].length, m.index + m[0].length + 1))) {
      let h = +m[2]; const mi = m[3] ? +m[3] : m[4] ? +m[4] : /반/.test(m[0]) ? 30 : 0;
      if (m[1] === "오후" && h < 12) h += 12; if (!m[1] && h >= 1 && h <= 6) h += 12;
      if (h < 24 && mi < 60) { out.time = String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0"); out.cut.push(m[0]); }
    }
  } else { const m = s.match(/(오전|오후)?\s*[0-9]{1,2}\s*(?:시(?![간수기험각])\s*(?:[0-9]{1,2}\s*분|반)?|:\s*[0-9]{2})/); if (m) out.cut.push(m[0]); }
  if (!out.time) out.hint = halfDay(s);
  if (out.hint) out.cut.push(out.hint);
  // 제출처(수정 91): 날짜·시각을 뺀 나머지에서 받는 사람·곳을 찾고, 없으면 장소
  let rest = s; for (const w of out.cut) rest = rest.replace(w, " ");
  const rcp = findRecipient(rest);
  if (rcp && s.includes(rcp.cut)) {
    out.place = rcp.who.replace(/([^생])님$/, "$1");   // 수정 97: 제출처는 직책까지만("교감님" → "교감", "선생님"은 그대로)
    // 받는 곳을 빼면 이름이 "제출" 한 마디만 남을 때는 이름에 남긴다: "교감님께 보고" → "교감님 보고"(수정 96)
    if (!new RegExp("^(?:" + ACT + "|보내기)$").test(cleanTitle(s, [...out.cut, rcp.cut]))) out.cut.push(rcp.cut);
  }
  else { out.place = findPlace(s); if (out.place) out.cut.push(out.place); }
  return out;
}
export function cleanTitle(text, cut) {
  text = normQuick(text, cut && cut.today);
  if (cut && cut.exact) {   // 쉼표로 나눠 적은 글(2026-12-17 사용자: "쉼표로 연결해서 직접 적은 것은 줄이지 말기"): 정보 칸·날짜만 빼고 적은 그대로
    // 정보 칸은 칸 통째로 뺀다(같은 말이 이름 칸에 있어도 그대로: "영재교육원 협의회, 1월 5일, 영재교육원", 2026-12-17 점검)
    const parts = String(text || "").split(/[,，]/).map((x) => x.trim()), more = [];
    for (const w of cut.filter(Boolean)) { const i = parts.lastIndexOf(w.trim()); if (i >= 0) parts[i] = ""; else more.push(w); }
    let e = " " + parts.filter(Boolean).join(", ").replace(/^\s*[0-9]{1,2}[.)]\s*(?=[가-힣A-Za-z])/, "") + " ";   // 목록 번호 "7." 빼기
    for (const w of more.sort((a, b) => b.length - a.length)) e = e.replace(w, " ");
    e = e.replace(/\s*[,，](?:\s*[,，])+/g, ",").replace(/^\s*[,，]+|[,，]+\s*$/g, "").replace(/\s*[,，]\s*/g, ", ")
      .replace(/(^|\s)(?:까지|에서|에|부터)(?=[\s,]|$)/g, " ").replace(/\s+/g, " ").replace(/^[\s,]+|[\s,]+$/g, "").trim();
    // 끝의 부탁·지시 말만 뺀다(2026-12-17 사용자: "~해 주세요, ~하세요, ~하기 등은 한정적으로 삭제해도 됨"): 칸마다 끝에서만
    e = e.split(", ").map(politeTail).join(", ");
    return e || String(text || "").trim();
  }
  let s = " " + normVerb(text).replace(/^\s*[0-9]{1,2}[.)]\s+(?=\S)/, "") + " ";   // 쪽지 목록 번호 "7. " 빼기
  for (const w of cut.filter(Boolean).sort((a, b) => b.length - a.length)) s = s.replace(w, " ");
  s = s.replace(/\s*[,，](?:\s*[,，])+/g, ",").replace(/^\s*[,，]+|[,，]+\s*$/g, "").replace(/\s*[,，]\s*/g, ", ");   // 쉼표 칸을 뺀 자리 정리(수정 103)
  s = s.replace(/장\s*소\s*[:：]/g, " ").replace(/[.。!?！？~]+(?=\s)/g, " ").replace(/\s*(?:에서|까지|에)(?=\s)/g, " ").replace(/\s+/g, " ").trim();
  s = spokenTail(s);
  // 수정 96: 내는 말은 끝으로 "제출 계획서" → "계획서 제출", 받는 곳 조사 빼기 "교무실로 제출" → "교무실 제출"
  s = s.replace(new RegExp("^(" + ACT + ")\\s+(?!.*" + ACT + ")(.*(?:서|증|록|표|지|철|물|문|자료|계획|명단|사진|파일))$"), "$2 $1");   // 뒤가 내는 물건일 때만("제출 서류 정리"는 그대로)
  s = s.replace(new RegExp("([가-힣A-Za-z0-9]+?)(?:으로|로|에게|께|한테|에)\\s+(" + ACT + "|보내기)$"), "$1 $2");
  s = s.replace(new RegExp("([^생])님\\s+(" + ACT + "|보내기)$"), "$1 $2");   // 수정 97: "교감님 보고" → "교감 보고"
  return s.length >= 2 ? s : String(text || "").trim();
}
export // 할 일 이름 끝의 부탁·지시 말: "입력해 주세요" → "입력", "제출 바랍니다" → "제출", "준비하세요·준비하기" → "준비"
function politeTail(x) {
  const t0 = x;
  x = normVerb(x).replace(/\s*(?:좀\s*)?(?:해|하여)?\s*(?:주세요|주시기\s*바랍니다|주십시오|주시면\s*(?:됩니다|돼요)|줘요|줘)$/, "")
    .replace(/\s*(?:부탁\s*(?:드립니다|드려요|드림|해요|합니다)|바랍니다|바람|요망)$/, "")
    .replace(/(\S)\s*(?:하세요|하십시오|합시다|할\s*것)$/, "$1").replace(/([가-힣]{2,}|[가-힣A-Za-z0-9]\s)\s*하기$/, "$1").trim();   // "말하기"는 그대로(2026-12-17 점검)
  return x.length >= 2 ? x : t0;
}
function spokenTail(s) {
  const t0 = s;
  s = s.replace(/\s*(?:좀\s*)?(?:해|하여)?\s*(?:주세요|주시기\s*바랍니다|주십시오|주시면\s*(?:됩니다|돼요)|줘요|줘)$/, "");
  s = s.replace(/\s*(?:부탁\s*(?:드립니다|드려요|드림|해요|합니다|함)|바랍니다|하세요|합니다|해요|하기로\s*(?:함|했어요|했음)|해야\s*(?:함|해|합니다|돼|됨|된다))$/, "");
  s = s.replace(/^(.*?\S{2,}?)(?:이|가)?\s+(?:있습니다|있어요|있음|있대요|있다|예정입니다|예정이에요|예정임|예정)$/, "$1");
  s = s.replace(/(\S)(?:입니다|이에요|예요)$/, "$1");
  s = s.replace(/([가-힣]{2,})\s*하기$/, "$1");   // "점검하기"·"회신 하기" → 끝 "하기" 빼기("말하기"는 그대로, 2026-12-17 점검)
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

/**
 * 말로 넣은 긴 한 줄 → 할 일 + 세부(2026-12-16, 콩이 메모). 짧은 한 줄은 quickTodo 와 같다.
 * 1) 메모: "안건은·준비물은·양식은·내용은·참고로·메모 …" 부터 끝까지는 메모(note)로
 *    "다음 주 수 3시 학년협의회 시청각실 안건은 겨울방학 계획" → 이름 "학년협의회" · 메모 "안건은 겨울방학 계획"
 * 2) 단계: "…하고 / 그리고 / 그 다음" 으로 나눈 칸 가운데 날짜가 있는 칸이 둘 이상이면 단계(steps)로
 *    "겨울학기 평가 파일 제출 내일까지 성적 입력하고 금요일까지 배움과 성장 제출"
 *    → 이름 "겨울학기 평가 파일 제출" · 단계 [성적 입력(내일), 배움과 성장 제출(금)] · 일정 = 첫 단계
 * 반환: { title, due, time, place, pri, hint, note, steps } (note·steps 는 없으면 null)
 */
const MEMO_CUE = /\s(?=(?:안건|준비물|양식|내용|참고\s*사항|유의\s*사항|주의\s*사항|비고)\s*(?:은|는|:|：)\s*\S|참고로\s|메모\s*(?:는|:|：)?\s+\S)/;
export function voiceTodo(text, today = new Date()) {
  const pr = readPri(text);
  let head = pr.text, note = null;
  const mc = head.match(MEMO_CUE);
  if (mc && mc.index >= 2) {
    note = head.slice(mc.index).trim().replace(/^메모\s*(?:는|:|：)?\s*/, "");
    head = head.slice(0, mc.index).trim();
  }
  const segs = head.split(/(?<=\S)(?:하고|이랑|랑)?\s+(?:그리고|그\s*다음(?:에)?|다음에)\s+|(?<=\S)하고\s+/).map((s) => s.trim()).filter(Boolean);
  const read = segs.map((s) => ({ s, f: readQuick(s, today) }));
  let steps = null, group = "";
  if (read.filter((x) => x.f.date).length >= 2) {
    const first = read[0];
    if (first.f.date) {   // 첫 칸 "겨울학기 평가 파일 제출 내일까지 성적 입력": 날짜 앞은 묶음 이름, 뒤는 첫 단계
      const w = first.f.cut.find((c) => c && first.s.includes(c) && /[0-9]|오늘|내일|모레|주|월|화|수|목|금|토|일/.test(c));
      const i = w ? first.s.indexOf(w) : -1;
      const before = i > 0 ? first.s.slice(0, i).trim() : "";
      const after = i >= 0 ? first.s.slice(i + w.length).replace(/^\s*(?:까지|에|부터)?\s*/, "").trim() : "";
      if (before.length >= 2 && after.length >= 2) { group = cleanTitle(before, []); first.s = first.s.slice(i).trim(); first.f = readQuick(first.s, today); }
    }
    steps = read.map((x, n) => ({ id: "s" + (n + 1), title: cleanTitle(x.s, x.f.cut), due: x.f.date || null, time: (x.f.date && x.f.time) || null, ...(x.f.place ? { place: x.f.place } : {}) }))
      .filter((x) => x.title);
    if (steps.length < 2) steps = null;
  }
  if (steps) {
    const nx = steps.find((x) => x.due) || steps[0];
    return { title: group || steps[0].title, due: nx.due, time: nx.time, place: null, pri: pr.pri || null, hint: "", note, steps };
  }
  const q = quickTodo(head, today);
  return { ...q, pri: pr.pri || q.pri, note, steps: null };
}
