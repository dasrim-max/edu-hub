// 붙여 넣은 쪽지 글에서 마감일을 찾는다. 서버로 보내지 않고 브라우저 안에서만 처리.
// findDeadlines(text, today) → 후보 목록(점수 높은 순), suggestTodo(text, today) → 할 일 제안 하나.

const WD = "일월화수목금토";
const DUE_AFTER = /^[\s)\]）.,]*(?:[0-9]{1,2}\s*[:시]\s*[0-9]{0,2}\s*분?\s*)?(?:\(.{1,3}?\)\s*)?(?:오전|오후)?\s*(?:[0-9]{1,2}\s*[:시]\s*[0-9]{0,2}\s*분?)?\s*(까지|한|마감|내|이내|전까지|중|필)/;
const DUE_BEFORE = /(제출|회신|기한|마감|신청|접수|기일|제출일|보고|입력|완료|등록|~|∼|〜)\s*[:：]?\s*[^\n]{0,12}$/;
const EVENT_BEFORE = /(일시|일정|시간|날짜|행사|연수|회의|교육)\s*[:：]?\s*[^\n]{0,6}$/;

function parseYmd(v) { const [y, m, d] = v.split("-").map(Number); return new Date(y, m - 1, d); }
function pad(n) { return String(n).padStart(2, "0"); }
function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function day0(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function addDays(d, n) { const x = day0(d); x.setDate(x.getDate() + n); return x; }
function valid(y, m, d) {
  const x = new Date(y, m - 1, d);
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d;
}

// 연도가 없으면 오늘에서 가장 가까운 해(두 달 전 ~ 열 달 뒤)로 정한다.
function pickYear(m, d, today, wd) {
  const t = day0(today);
  const years = [t.getFullYear() - 1, t.getFullYear(), t.getFullYear() + 1].filter((y) => valid(y, m, d));
  // 요일이 적혀 있으면 요일이 맞는 해를 먼저
  const fit = wd == null ? years : years.filter((y) => new Date(y, m - 1, d).getDay() === wd);
  const pool = fit.length ? fit : years;
  let best = null, bestGap = Infinity;
  for (const y of pool) {
    const gap = (new Date(y, m - 1, d) - t) / 864e5;
    const cost = gap < -60 ? 1e6 - gap : gap > 300 ? 1e5 + gap : Math.abs(gap) + (gap < 0 ? 30 : 0);
    if (cost < bestGap) { bestGap = cost; best = y; }
  }
  return best;
}

function readTime(s) {
  // s: 날짜 바로 뒤 글(최대 16자). "17시", "오후 3시 30분", "15:00", "(수) 14:00"
  const m = s.match(/^[\s.,)）]*(?:\([^)]{1,3}\)\s*)?(오전|오후)?\s*([0-9]{1,2})\s*(?::\s*([0-9]{2})|시\s*(?:([0-9]{1,2})\s*분|반)?)/);
  if (!m) return null;
  let h = +m[2];
  const min = m[3] ? +m[3] : m[4] ? +m[4] : /반/.test(m[0]) ? 30 : 0;
  if (m[1] === "오후" && h < 12) h += 12;
  if (!m[1] && h >= 1 && h <= 6 && !m[3]) h += 12; // "3시"는 보통 오후
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

function weekdayAt(text, end) {
  const m = text.slice(end, end + 6).match(/^\s*\.?\s*[(（]?\s*([일월화수목금토])\s*(?:요일)?\s*[)）]/);
  return m ? { wd: WD.indexOf(m[1]), len: m[0].length } : null;
}

// 날만 있을 때: 이번 달·다음 달·다다음 달 중 오늘 이후로 가장 가까운 날(요일이 있으면 요일이 맞는 날)
function dayInMonth(today, d, wd) {
  const t = day0(today);
  for (let k = 0; k < 3; k++) {
    const y = t.getFullYear() + Math.floor((t.getMonth() + k) / 12), mo = (t.getMonth() + k) % 12 + 1;
    if (!valid(y, mo, d)) continue;
    const x = new Date(y, mo - 1, d);
    if (x < t) continue;
    if (wd != null && x.getDay() !== wd) continue;
    return x;
  }
  return null;
}

function nextWeekday(today, wd, weekOffset) {
  const t = day0(today);
  if (weekOffset == null) { // "금요일까지": 오늘 포함 다음 그 요일
    return addDays(t, (wd - t.getDay() + 7) % 7);
  }
  const monday = addDays(t, -((t.getDay() + 6) % 7));
  return addDays(monday, weekOffset * 7 + ((wd + 6) % 7));
}

export function findDeadlines(text, today = new Date()) {
  const src = String(text || "");
  const found = [];
  const add = (date, index, len, label, bonus = 0) => {
    if (!date) return;
    const after = src.slice(index + len, index + len + 24);
    const before = src.slice(Math.max(0, index - 24), index);
    const time = readTime(after);
    let score = bonus;
    if (DUE_AFTER.test(after)) score += 3;
    if (DUE_BEFORE.test(before)) score += 2;
    if (EVENT_BEFORE.test(before)) score += 1;
    const gap = (day0(date) - day0(today)) / 864e5;
    if (gap < 0) score -= 3;
    if (/^자(?:\s|$|로|에)/.test(src.slice(index + len, index + len + 2))) score -= 6; // "2월28일자" = 기준일
    if (/(?:평정|근무|재직|적용|시행|운영|계약)\s*기간\s*[:：]?\s*[΄'‘’]?\s*$|(?:개정|근거|시행)\s*[(（]\s*[΄'‘’]?\s*$/.test(before)) score -= 6; // 기간·근거 날짜
    if (label === "날짜" && index < 40 && score === 0) score -= 1; // 맨 앞 제목 속 날짜("26.12.2 알레르기 안내")
    found.push({ date: ymd(date), time, index, match: src.substr(index, len).trim(), label, score });
  };

  let m;
  // 1) 2026년 12월 10일 / 12월 10일
  const reKor = /(?:(20[0-9]{2}|[0-9]{2})\s*년\s*)?([0-9]{1,2})\s*월\s*([0-9]{1,2})\s*일/g;
  while ((m = reKor.exec(src))) {
    const mo = +m[2], d = +m[3];
    const w = weekdayAt(src, m.index + m[0].length);
    let y = m[1] ? (+m[1] < 100 ? 2000 + +m[1] : +m[1]) : pickYear(mo, d, today, w && w.wd);
    if (y && valid(y, mo, d)) add(new Date(y, mo - 1, d), m.index, m[0].length + (w ? w.len : 0), "날짜");
  }
  // 2) 2026.12.10. / 26.12.10 / 12.10.(수) / 12/10 / 2026-12-10
  const reNum = /(?<![0-9.])(?:(20[0-9]{2}|[0-9]{2})\s*[.\-/]\s*)?([0-9]{1,2})\s*[.\/\-]\s*([0-9]{1,2})(?![0-9])\.?/g;
  while ((m = reNum.exec(src))) {
    const pre = src.slice(Math.max(0, m.index - 1), m.index);
    if (/[0-9:]/.test(pre)) continue;
    const mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    if (/^\s*일/.test(src.slice(m.index + m[0].length))) continue; // "1. 16일" = 번호 + 날
    const w = weekdayAt(src, m.index + m[0].length);
    const hasYear = !!m[1];
    // 연도도 요일도 없는 "3.5" 같은 숫자는 소수일 수 있으니, 점 뒤 마침표나 날짜 단서가 있어야 인정
    if (!hasYear && !w && !/[./]$/.test(m[0]) && !/\//.test(m[0])) {
      const after = src.slice(m.index + m[0].length, m.index + m[0].length + 6);
      if (!/^\s*(까지|한|마감|\(|~)/.test(after)) continue;
    }
    const y = hasYear ? (+m[1] < 100 ? 2000 + +m[1] : +m[1]) : pickYear(mo, d, today, w && w.wd);
    if (y && valid(y, mo, d)) add(new Date(y, mo - 1, d), m.index, m[0].length + (w ? w.len : 0), "날짜");
  }
  // 2-1) 날만 있는 날짜(달은 가까운 앞날로): 요일이 붙거나 "까지"가 붙을 때만(“3일 이내” 같은 기간 제외)
  const reDay = /(?<![0-9월.\/])((?:[0-9]{1,2}\s*일\s*[,、·]\s*(?:및\s*)?)*[0-9]{1,2}\s*일)(?!\s*(?:간|동안|이내|이상|전|후|마다|째))(\s*[(（]?\s*([일월화수목금토])\s*(?:요일)?\s*[)）]?)?/g;
  while ((m = reDay.exec(src))) {
    const wd = m[3] ? WD.indexOf(m[3]) : null;
    const afterAll = src.slice(m.index + m[0].length, m.index + m[0].length + 6);
    if (wd == null && !/^\s*(까지|마감|한|내)/.test(afterAll)) continue;
    const parts = [...m[1].matchAll(/([0-9]{1,2})\s*일/g)];
    for (const pm of parts) {
      const d = +pm[1];
      const date = dayInMonth(today, d, wd);
      if (!date) continue;
      const at = m.index + pm.index;
      const last = pm === parts[parts.length - 1];
      add(date, at, last ? m[0].length - pm.index : pm[0].length, "날짜");
    }
  }
  // 3) 오늘·금일·내일·익일·모레
  const reRel = /(오늘|금일|당일|내일|익일|명일|모레)/g;
  const relDays = { 오늘: 0, 금일: 0, 당일: 0, 내일: 1, 익일: 1, 명일: 1, 모레: 2 };
  while ((m = reRel.exec(src))) if (!/^\s*[(（]\s*[0-9]/.test(src.slice(m.index + m[0].length, m.index + m[0].length + 5))) add(addDays(today, relDays[m[1]]), m.index, m[0].length, m[1], -1); // "까지" 같은 말이 붙어야 마감
  // 4) 이번 주 금요일 / 다음 주 월요일 / 금요일까지
  const reWd = /(?:(이번\s*주|금주|다음\s*주|차주|다다음\s*주)\s*)?([일월화수목금토])요일/g;
  while ((m = reWd.exec(src))) {
    const pre = src.slice(Math.max(0, m.index - 3), m.index);
    if (/[(（]\s*$/.test(pre)) continue; // "(금요일)"은 앞 날짜의 요일
    if (/^\s*[(（]\s*[0-9]/.test(src.slice(m.index + m[0].length, m.index + m[0].length + 5))) continue; // "다음주 수요일(10/21)" → 괄호 날짜만
    const w = m[1] ? m[1].replace(/\s/g, "") : null;
    const off = w == null ? null : /다다음/.test(w) ? 2 : /다음|차주/.test(w) ? 1 : 0;
    add(nextWeekday(today, WD.indexOf(m[2]), off), m.index, m[0].length, m[0].replace(/\s+/g, " "), -1);
  }
  // 5) 이번 주 중 / 이번 주까지 → 금요일
  const reWeek = /(이번\s*주|금주|다음\s*주|차주)\s*(?:중|내|까지)/g;
  while ((m = reWeek.exec(src))) {
    const off = /다음|차주/.test(m[1]) ? 1 : 0;
    add(nextWeekday(today, 5, off), m.index, m[0].length, m[0].replace(/\s+/g, " "), 2);
  }

  // 같은 자리에서 겹친 후보 정리(긴 것 우선)
  found.sort((a, b) => a.index - b.index || b.match.length - a.match.length);
  const out = [];
  for (const c of found) {
    const last = out[out.length - 1];
    if (last && c.index < last.index + last.match.length) continue;
    out.push(c);
  }
  // 기간 "12.8.(월)~12.12.(금)": 끝 날짜가 마감
  for (let i = 1; i < out.length; i++) {
    const between = src.slice(out[i - 1].index + out[i - 1].match.length, out[i].index);
    if (/^\s*[~∼〜\-–]\s*[΄'‘’]?\s*$/.test(between)) {
      if ((parseYmd(out[i].date) - parseYmd(out[i - 1].date)) / 864e5 > 60) { out[i].score -= 6; out[i - 1].score -= 6; continue; } // 1년 같은 긴 기간은 마감 아님
      out[i].score += 2; out[i - 1].score -= 1;
    }
  }
  return out.sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
}

// 해 달라는 말(요청)이 있는지: 있으면 할 일, 없으면 안내(읽고 넘어갈 글)로 본다.
const ASK = /(제출|회신|입력|신청|작성|기재|보내\s*주|올려\s*주|부탁|협조|바랍니다|바람|요청|해\s*주시|해\s*주세요|하시기|하세요|완료|등록|참석|응답|설문|서명|결재|수합|검토|확인\s*(?:바|부탁|해\s*주|요망)|요망|필수)/;
const INFO = /(안내|알림|공지|공유|소식|찾습니다|분실|보관|인사|감사합니다|축하)/;

// 붙여 넣은 글의 첫 줄을 제목으로, 가장 그럴듯한 날짜를 마감으로 제안한다.
export function suggestTodo(text, today = new Date()) {
  const lines = String(text || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const GREET = /^(선생님[,!.\s]*)?(안녕하(세요|십니까)|좋은\s*(아침|하루|오후)|수고\s*(많으|하십)|고생\s*많으|감사합니다|선생님[,!.\s]*$)/;
  const first = lines.map((l) => l.replace(HELLO, "").trim()).find((l) => l && !GREET.test(l) && !(SELF.test(l) && l.length < 40)) || lines[0] || "";
  let title = first.replace(/^((re|fw|fwd|답장|전달)\s*(\([0-9]+\))?\s*:\s*)+/i, "").replace(/\s+/g, " ")
    .replace(/\s*[(（][^)）]*[)）]\s*$/, "").replace(/\s*(?:을|를)?\s*안내\s*(?:해\s*)?드립니다[.!~^\s]*$/, "").trim() || first;
  if (title.length > 80) title = title.slice(0, 79) + "…";
  const candidates = findDeadlines(text, today);
  const top = candidates.find((c) => c.score >= 0) || null;
  const body = String(text || "");
  // "참고하시기 바랍니다"·"양해 부탁드립니다" 같은 인사말은 할 일을 시키는 말이 아니다(수정 40: 안내 쪽지가 할 일로 바로 들어가지 않게)
  const REF = /(?:참고|숙지|양지|양해|이해)\s*(?:하시기|해\s*주시기|하여\s*주시기|해\s*주십시오|해\s*주세요|하세요|바랍니다|바람|부탁)[^.\n]*/g;
  const asks = ASK.test(body.replace(REF, " "));
  // kind: "due" 마감 있는 할 일 · "todo" 마감 없는 할 일 · "info" 안내(할 일 아님으로 보임)
  const CHOICE = /(가능하실까요|가능하신지|가능하신\s*(날|시간|일정)|가능한\s*(날|시간|일정)|어려우시면|안\s*되시면|힘드시면|편하신\s*(날|시간)|모두\s*가능|중\s*(?:에서\s*)?(?:하루|한\s*날|선택|골라)|희망\s*(일|날짜)|택\s*1|선택해\s*주)/;
  const options = candidates.filter((c) => c.score >= -1 && c.date >= ymd(today))
    .filter((c, i, a) => a.findIndex((x) => x.date === c.date && x.time === c.time) === i)
    .sort((a, b) => a.date.localeCompare(b.date));
  const choose = CHOICE.test(body) && options.length >= 2;
  // kind: "choice" 날짜 고르기 · "due" 마감 있는 할 일 · "todo" 마감 없는 할 일 · "info" 안내
  const kind = choose ? "choice" : top ? "due" : asks ? "todo" : "info";
  let requests = findRequests(body, title), steps = null, groups = null;
  // 한 줄 요약과 일정표
  const sum = summarize(body, top ? top.index : -1, top ? candidates.filter((c) => c.date === top.date).map((c) => c.index) : []);
  const plan = readPlan(body, today);
  let due = top ? top.date : null, time = top ? top.time : null, place = sum.place, sure = !!top && top.score >= 2;
  let memo = sum.memo.slice();
  const md = (a, b) => a === b ? _fmtMd(a) : `${_fmtMd(a)}~${_fmtMd(b)}`;
  if (plan.mode === "table") {
    const mine = plan.rows.filter((r) => r.mine);
    const main = mine.find((r) => /신청|제출|입력/.test(r.label)) || mine[0];
    memo = memo.filter((x) => !/^[0-9]+\./.test(x));
    if (main) {
      due = main.due; time = main.time || null; place = main.place || place; sure = true;
      if (main.from !== main.due) memo.unshift(`${main.label} 기간 ${md(main.from, main.due)}`);
      const later = plan.rows.filter((r) => r !== main).map((r) => `${md(r.from, r.due)} ${r.label}`);
      if (later.length) memo.push("이후 일정: " + later.join(", "));
      if (!sum.title) title = main.label;
    }
    requests = [];
  } else if (plan.mode === "list") {
    // 한 업무에 날짜별 단계가 여럿: 묶음 하나 + 하위 단계(수정 32)
    steps = plan.rows.map((r) => ({ title: r.label, due: r.due, time: r.time || null, ...(r.place ? { place: r.place } : {}), ...(r.note ? { note: r.note } : {}) }));
    requests = []; memo = memo.filter((x) => !/^다른 마감/.test(x));
    due = steps[0].due; time = steps[0].time; sure = true;
    groups = groupSteps(lines, steps);
  } else if (sum.title) requests = []; // 요약 제목이 있으면 그것 하나로
  if (sum.title) title = sum.title;
  if (sum.title && !plan.mode && due) {
    const other = candidates.filter((c) => c.score >= 0 && c.date !== due && /까지|마감/.test(body.slice(c.index + c.match.length, c.index + c.match.length + 12)));
    if (other.length) memo.push("다른 마감: " + [...new Set(other.map((c) => _fmtMd(c.date)))].join(", "));
  }
  // 날짜 대신 기간("12월 중에", "이번 주 안에", "방학 전까지") + 집행·제출… 요청 → 그 문장을 제목으로, 기간 끝을 일정으로(수정 51)
  if (!top && !plan.mode) {
    const pa = readPeriodAsk(body, today);
    if (pa) { title = pa.title; requests = []; if (pa.due) { due = pa.due; sure = false; } }
  }
  // 과목(단원 / 단원), 과목(단원) + 공통 할 일 → 할 일 하나 + 단원별 단계(수정 50)
  if (!steps && plan.mode !== "table") {
    const g = readUnits(body);
    if (g) { title = g.title; steps = g.steps.map((x) => ({ title: x, due, time })); requests = []; }
  }
  if (!time && due && sum.time) time = sum.time;
  if (!place && requests && requests.length === 1 && requests[0].place) place = requests[0].place;   // 받는 곳이 붙은 요청 하나면 제출처로
  return {
    kind: kind === "info" && (sum.title || plan.mode) ? (due ? "due" : "todo") : kind === "todo" && due ? "due" : kind,
    requests,
    steps,
    groups,
    place,
    memo: memo.join("\n"),
    links: findLinks(body),
    past: !!due && due < ymd(today),
    plan: plan.mode,
    options: choose ? options : [],
    asks,
    looksInfo: INFO.test(title),
    title,
    due,
    time,
    sure,
    candidates,
  };
}

// 요청 문장을 찾아 짧은 할 일("○○ 제출하기")로 바꾼다. 브라우저 안에서만, 규칙으로.
const VERBS = [
  [/제출/, "제출하기"], [/회신|답장|답변/, "회신하기"], [/입력/, "입력하기"], [/신청/, "신청하기"],
  [/작성|기재/, "작성하기"], [/보내\s*주|보내주|송부/, "보내기"], [/올려\s*주|올려주|업로드/, "올리기"],
  [/수합/, "수합하기"], [/검토/, "검토하기"], [/결재/, "결재하기"], [/서명/, "서명하기"], [/참석|참여/, "참석하기"],
  [/응답|설문/, "설문 응답하기"], [/살펴|읽어|열람/, "살펴보기"], [/연락/, "연락하기"], [/확인/, "확인하기"], [/등록/, "등록하기"],
];
const ASK_END = /(바랍니다|바람|부탁|주세요|주십시오|주시기|요망|하세요|하시기|해\s*주|드립니다|필수|요청)/;
const GREET_LINE = /^(선생님[,!.\s]*)?(안녕하(세요|십니까)|좋은\s*(아침|하루|오후)|수고\s*(많으|하십)|고생\s*많으|감사합니다|선생님[,!.\s]*$)/;

function topicOf(title) {
  const first = title.split(/(?<=[다요])[.!?]\s*/)[0];
  return first.replace(/^\[[^\]]*\]\s*/, "").replace(/\s*(입니다|이에요|예요|안내|알림|요청|건|관련|의\s*건)[.!\s]*$/g, "").trim();
}

export function findRequests(text, title = "") {
  const sents = String(text || "").split(/\n|(?<=[다요까죠])[.!?]+\s+/).map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (let sent of sents) {
    if (GREET_LINE.test(sent) || !ASK_END.test(sent) || /공람|보내\s*드리|보내드립/.test(sent)) continue;
    sent = sent.replace(/^([0-9]+[.)]|[-*•·]|※)\s*/, "").replace(/^(선생님|혹시|그리고|또한)[,\s]+/, "");
    let best = null;
    for (const [re, name] of VERBS) {
      const g = new RegExp(re.source, "g"); let m;
      while ((m = g.exec(sent))) if (!best || m.index > best.index) best = { index: m.index, name };
    }
    if (!best) continue;
    let toPre = "";
    let obj = sent.slice(0, best.index)
      .replace(/[0-9]{1,2}\s*월\s*[0-9]{1,2}\s*일\s*(?:[(（]\s*[일월화수목금토]\s*[)）])?[^가-힣]*|[0-9]{1,2}\s*[./]\s*[0-9]{1,2}\.?\s*(\([^)]*\))?/g, " ") // 날짜는 따로 보이니 뺀다
      .replace(/(까지|이내에?|안에|중으로)\s*/g, " ")
      .replace(/\s*(및|후|하시고|보시고|하고|고)\s*$/g, "")
      .replace(/[,.\s]+$/g, "").replace(/\s+/g, " ").trim()
      .replace(/^.*?(?:께서는|께서|들께서는)\s+/, "")                       // "담임 선생님께서는 …" 주어는 뺀다(수정 40)
      .replace(/^(.*\S)(?:을|를)\s+(\S+?)(으로|로|에게|께|에)$/, (w, a, b, j) => { if (j !== "에" && !(j === "로" && /으$/.test(b))) toPre = b; return a; });   // "결과를 학생부로" → "결과"(받는 곳은 제출처로)
    if (obj.length < 2) obj = topicOf(title);
    if (obj.length > 40) obj = "…" + obj.slice(-39);
    // "이수증 2반으로 보내주세요" → 이름 "이수증 제출", 제출처 "2반"(받는 사람·곳이 끝에 붙어 있을 때, 2026-12-16)
    let to = "", rm;
    if (/^(?:보내기|제출하기)$/.test(best.name) && toPre && !/^(?:메일|이메일|메신저|업무메신저|쿨메신저|문서|파일|공문|우편|팩스|카톡|카카오톡|구글폼|폼|온라인|출력물|개별|개인|직접|서면|각자|따로)$/.test(toPre)) to = toPre.replace(/([^생])님$/, "$1");
    else if (/^(?:보내기|제출하기)$/.test(best.name) && (rm = obj.match(/^(.*\S)\s+([가-힣A-Za-z0-9-]{1,14}?)\s*(으로|로|에게|께|한테)$/)) && !/^(?:메일|이메일|메신저|업무메신저|쿨메신저|문서|파일|공문|우편|팩스|카톡|카카오톡|구글폼|폼|온라인|출력물|개별|개인|직접|서면|각자|따로)$/.test(rm[2]) && !(rm[3] === "로" && /으$/.test(rm[2]))) {
      obj = rm[1].trim(); to = rm[2].replace(/([^생])님$/, "$1");
    }
    const task = (obj ? obj + " " : "") + (to ? "제출" : best.name);
    if (!out.some((o) => o.task === task)) out.push({ task, from: sent, ...(to ? { place: to } : {}) });
  }
  return out;
}

// "과학(2.날씨와우리생활 / 3. 열과 우리생활), 영어(11 Where Is the Library?) 평가 기준안 입력 부탁드립니다"
// → { title: "평가 기준안 입력", steps: ["과학 2.날씨와우리생활 평가 기준안 입력", …] }. 단원 이름은 적힌 그대로 둔다.
const UNIT_VERB = /(입력|제출|작성|등록|업로드|올리기|검토|확인|수정|탑재|기재)/;
export function readUnits(text) {
  for (const line of String(text || "").split(/\n/)) {
    const G = /([가-힣A-Za-z]{1,10})\s*[(（]([^()（）]{2,80})[)）]\s*(?:,|，|및|와|과)?\s*/g;
    const groups = []; let m, end = -1, start = -1;
    while ((m = G.exec(line))) {
      if (end >= 0 && m.index !== end) { groups.length = 0; start = -1; }   // 이어진 묶음만
      if (start < 0) start = m.index;
      const units = m[2].split(/\s*[\/／,，·]\s*|\s+및\s+/).map((u) => u.trim()).filter(Boolean);
      // 단원처럼 보여야 한다: 글자가 있고, 날짜·요일·시각이 아님("(12/15)", "(금)", "(오후 3시)"는 빼기)
      const ok = units.length && units.every((u) => /[가-힣A-Za-z]{2,}/.test(u) && !/[0-9]\s*(?:월|일|시|분)|^[월화수목금토일](?:요일)?$|오전|오후|까지/.test(u));
      if (!ok) { groups.length = 0; start = -1; end = -1; continue; }
      groups.push({ subj: m[1], units }); end = G.lastIndex;
    }
    if (!groups.length) continue;
    const count = groups.reduce((n, g) => n + g.units.length, 0);
    if (count < 2) continue;
    const tail = line.slice(end).match(new RegExp("^\\s*([^.!?\\n]{0,30}?" + UNIT_VERB.source + ")"));
    if (!tail) continue;
    if (/^[은는이가도]\s/.test(line.slice(end))) continue;   // "○○(…)는 …"은 단원 묶음이 아니다
    const task = tail[1].replace(/\s+/g, " ").replace(/(?:을|를)$/, "").trim();
    if (UNIT_VERB.test(task) && task.replace(UNIT_VERB, "").trim().length < 2) continue;   // "결과보고서(한글, PDF) 제출"처럼 할 일 이름이 없으면 단원이 아니다
    const steps = [];
    for (const g of groups) for (const u of g.units) steps.push(`${g.subj} ${u} ${task}`);
    return { title: task, steps };
  }
  return null;
}

// "교육운영비(교육운영비, 학생복지비, 학습준비물비)는 12월 중에 집행해 주시기 바랍니다"
// → { title: "교육운영비(교육운영비, 학생복지비, 학습준비물비)는 12월 중에 집행", due: 그달 말일 }
const PERIOD = "([0-9]{1,2})\\s*월\\s*(?:중순|중|말|초순|초|안)|이번\\s*(?:주|달)\\s*(?:중|안)|금주\\s*중|금월\\s*중|(?:겨울|여름)?\\s*방학\\s*전|학기\\s*(?:중|말)";
const PERIOD_ACT = "(집행|제출|확인|입력|작성|신청|회신|등록|정리|완료|반납|사용|처리|구입|구매)";
export function readPeriodAsk(text, today = new Date()) {
  const re = new RegExp("^(.{2,80}?)(" + PERIOD + ")\\s*(?:에|까지|내에|이내에?|안에)?\\s*" + PERIOD_ACT + "(?:해|하여|하시|을|를|이|가)?");
  const sents = String(text || "").split(/\n|(?<=[다요])[.!]\s*/).map((x) => x.trim()).filter(Boolean);
  for (let sent of sents) {
    if (!/(바랍니다|부탁|주세요|주십시오|요망|하시기)/.test(sent)) continue;
    sent = sent.replace(/^(?:특히|꼭|반드시|다시\s*한\s*번|혹시)\s*/, "");
    const m = sent.match(re); if (!m) continue;
    const act = m[m.length - 1];
    const t = (sent.slice(0, sent.indexOf(act, m[1].length)) + act).replace(/\s+/g, " ").trim();
    let due = null;
    if (m[3]) {   // N월 중 → 그달 말일(지난 달이면 내년)
      const mo = +m[3], y = today.getFullYear() + (mo < today.getMonth() + 1 - 6 ? 1 : 0);
      const last = new Date(y, mo, 0); due = ymd(last);
      if (/중순/.test(m[2])) due = ymd(new Date(y, mo - 1, 20));
      if (/초/.test(m[2])) due = ymd(new Date(y, mo - 1, 10));
    } else if (/이번\s*주|금주/.test(m[2])) { const d = new Date(today); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); due = ymd(d); }
    else if (/이번\s*달|금월/.test(m[2])) due = ymd(new Date(today.getFullYear(), today.getMonth() + 1, 0));
    return { title: t, due };
  }
  return null;
}

/* ===== 한 줄 요약: 쪽지에서 "주제 + 할 일"을 뽑는다 (규칙만, 브라우저 안에서) ===== */
const ACTS = [
  [/입력/, "입력"], [/제출|내\s*주시|보내\s*주|보내주|올려\s*주|올려주/, "제출"], [/등록/, "등록"], [/작성/, "작성"],
  [/회신|메[세시]지\s*(?:로\s*)?주|답장|답변/, "회신"], [/신청/, "신청"], [/참석|참여/, "참석"],
];
const SELF = /(담당|부장|업무)[^.!?\n]{0,16}(입니다|이에요|예요)/;
const HELLO = /^(?:선생님[,!.~\s]*)?(?:안?녕하(?:세요|십니까)|좋은\s*(?:아침|하루|오후)[^\s]*|수고\s*많으[^\s]*)[?!.~^\s]*(?:선생님[,!.~^\s]*)?/;
function cleanTopic(t) {
  return String(t || "").trim()
    .replace(HELLO, "").replace(/^[\^~!.,\s]+/, "")
    .replace(/^(?:바쁘셔서[^\s]*|놓치셨을까[^\s]*|다시|혹시|오늘|금일)\s*/g, "")
    .replace(/^(?:20)?[0-9]{2}\s*학년도?\s*/, "").replace(/^(?:경기도|교육청|경기도교육청)\s*/, "").replace(/^(?:초등학교|중학교|고등학교)\s*/, "")
    .replace(/[0-9]{4}\s*년\s*[0-9]{1,2}\s*월\s*[0-9]{1,2}\s*일\s*자\s*/, "")
    .replace(/\s*(?:과|와)$/, "").replace(/\s+/g, " ").trim();
}
export function summarize(text, dueIndex = -1, sameDay = []) {
  const src = String(text || "");
  const all = src.replace(/\s+/g, " ");
  const W = "([^\\s.,~!^?]+(?:\\s[^\\s.,~!^?]+){0,5}?)\\s*(?:과|와)?\\s*";
  let topic = null, m;
  if ((m = all.match(/([^.!?]+?)(?:을|를)\s*(?:제출|회신|작성|입력)하라는\s*공문/))) topic = m[1].replace(/(?:을|를)\s*위한\s*/, " ");
  else if ((m = all.match(new RegExp(W + "관련하여")))) topic = m[1];
  else if ((m = all.match(new RegExp(W + "(?:관련|에\\s*대해)\\s*(?:안내|알려|말씀)")))) topic = m[1];
  else if ((m = all.match(/([^\s.,~!]+(?:\([^)]*\))?)\s*(?:실시|운영|추진|제출)를?을?\s*위하여/))) topic = m[1];
  else if ((m = all.match(/([가-힣A-Za-z0-9·\s]{2,24}?)\s*공문이\s*(?:도착|왔|접수)/))) topic = m[1];
  // "2026학년도 마지막 도서 구입 신청을 받고 있습니다" → 주제 "도서 구입", 할 일 "신청"(받는 쪽 안내 쪽지, 2026-12-16)
  let fixedAct = "";
  if (!topic && (m = all.match(/([^.!?]{2,60}?)\s*(신청|접수|수요\s*조사)(?:을|를)?\s*받(?:고\s*있|습니다|아요|겠|는)/))) {
    const ws = m[1].trim().split(/\s+/), keep = [];
    for (let i = ws.length - 1; i >= 0 && keep.length < 4; i--) { if (/(?:를|을|에서|해서|부터|통해|에게|에|하고|하며|하여|으며|는|은)$/.test(ws[i])) break; keep.unshift(ws[i]); }
    topic = keep.join(" ").replace(/^(?:20)?[0-9]{2}\s*학년도?\s*/, "").replace(/^(?:(?:올해|이번|금년|마지막|최종|추가|하반기|상반기|[0-9]차)\s+)+/, "");
    if (topic) fixedAct = m[2].replace(/\s+/g, " ");
  }
  topic = topic ? cleanTopic(topic.replace(/^.*?(?:과|와)\s*함께\s*/, "")) : "";   // "…일정과 함께 겨울학기 평가" → "겨울학기 평가"
  if (topic.length < 2 || topic.length > 40) topic = "";
  // 마감 문장(“까지”): 할 일 동사·장소·시간 힌트
  const lines = src.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  let dl = "";
  if (dueIndex >= 0) { const a = src.lastIndexOf("\n", dueIndex) + 1, b = src.indexOf("\n", dueIndex); dl = src.slice(a, b < 0 ? undefined : b).trim(); }
  // 같은 날짜가 여러 줄에 있으면("…까지 '문서'에 입력 부탁드립니다" / "(제출 기한이 '12월 9일'까지랍니다)") 할 일이 가장 잘 적힌 줄을 고른다
  const lineAt = (i) => { const a = src.lastIndexOf("\n", i) + 1, b = src.indexOf("\n", i); return src.slice(a, b < 0 ? undefined : b).trim(); };
  const rate = (l) => (/까지|마감/.test(l) ? 2 : 0) + (/['‘"“][^'’"”]{2,30}['’"”]\s*(?:에|으로|로)\s/.test(l) ? 3 : 0) + (/부탁|바랍니다|주시기|주세요|주시면/.test(l) ? 2 : 0) + (ACTS.some(([re]) => re.test(l)) ? 1 : 0) - (/^[(（※*]/.test(l) ? 3 : 0);
  const pool = [...new Set([dueIndex, ...sameDay].filter((i) => i >= 0).map(lineAt))];
  if (pool.length > 1) dl = pool.sort((x, y) => rate(y) - rate(x))[0];
  if (!/까지|마감/.test(dl)) dl = lines.filter((l) => /까지/.test(l)).find((l) => ACTS.some(([re]) => re.test(l))) || lines.find((l) => /까지/.test(l)) || dl;
  let act = null;
  for (const [re, name] of ACTS) if (re.test(dl)) { act = name; break; }
  if (!act && topic) for (const [re, name] of ACTS) if (re.test(all) && !/보내\s*드리/.test(all.match(re)[0])) { act = name; break; }
  const om = all.match(/(제출|입력|작성)해야\s*(?:하는|할)\s*([가-힣]{1,6})(?=\s|$)/), obj = om && om[2].replace(/(?:도|을|를|은|는)$/, "");
  if (om && topic) act = om[1];   // "제출해야 하는 파일" → 할 일 동사는 제출
  if (topic && obj && !topic.endsWith(obj)) topic += " " + obj;
  if (fixedAct) act = fixedAct;
  if (topic && act && /(입력|제출|등록|작성|회신|신청|참석)$/.test(topic)) act = null;
  const optional = /원하시는\s*분|희망하시는\s*분|희망자|혹시[^.!?]{0,24}있으시면/.test(all) ? "희망자"
    : /해당자|해당\s*교원|실적이\s*있는\s*교원/.test(all) ? "해당자" : "";
  const title = topic ? `${topic}${act ? " " + act : ""}${optional ? ` (${optional})` : ""}` : "";
  // 어디에: '따옴표 이름'에 / …에 (싸인하여) 제출 / 메시지로
  let place = (dl.match(/['‘"“]([^'’"”]{2,30})['’"”]\s*(?:에|으로|로)/) || [])[1] || "";
  if (!place && (m = dl.match(/^(.{2,30}?)에\s*(?:싸인|서명)[^\s]*\s/))) place = m[1].trim();
  if (!place && (m = dl.match(/([가-힣0-9]+(?:\s[가-힣0-9]+){0,5}\s*(?:바구니|함|상자|책상\s*위))에\s/))) place = m[1].trim();
  if (!place && /메[세시]지\s*(?:로\s*)?주/.test(dl)) place = "메신저로 회신";
  // "아래 구글시트에 작성해 주세요" → 제출처 "구글시트"(인사말의 "○○도서관입니다"를 제출처로 잡지 않게, 2026-12-16)
  if (!place && (m = dl.match(/구글\s*(시트|폼|문서|스프레드시트|드라이브)|(설문지|패들렛)/))) place = m[1] ? "구글" + m[1].replace("스프레드시트", "시트") : m[2];
  const time = /아침/.test(dl) ? "08:30" : /점심/.test(dl) ? "12:00" : /퇴근/.test(dl) ? "16:30" : "";
  // 메모: 날짜 없는 번호 목록, 준비 순서, 철 순서
  const memo = [];
  const items = lines.filter((l) => /^[0-9]+\.\s*\S/.test(l) && !/[0-9]{1,2}\s*일|[0-9]{1,2}\s*[./]\s*[0-9]{1,2}|:\s*$/.test(l) && l.length <= 60).map((l) => l.replace(/\s+/g, " "));
  if (items.length >= 2 && items.length <= 6) memo.push(...items);
  const steps = [];
  if (/출력/.test(all)) steps.push("출력");
  if (/클립/.test(all)) steps.push(/스테이플러\s*(?:찍지|하지)\s*마/.test(all) ? "클립으로 철하기(스테이플러 ×)" : "클립으로 철하기");
  if (/싸인|서명/.test(all) && steps.length) steps.push("싸인");
  if (steps.length >= 2) memo.push(steps.join(" → "));
  if ((m = all.match(/([^\s,]+(?:\s*-\s*[^\s-]+(?:\s[^\s-]+)?){2,})\s*순으로\s*철/))) memo.push("철 순서: " + m[1].replace(/\s*-\s*/g, "-"));
  if ((m = all.match(/[(（]\s*문의\s*[:：]?\s*([^)）]{1,20})[)）]/))) memo.push("문의 " + m[1].trim());
  // ※ 유의사항 중 내가 지킬 것만 짧게(작성·까지·가능·함께·꼭), "제외될 수 있습니다" 같은 안내는 뺀다(2026-12-16)
  const notes = lines.filter((l) => /^※/.test(l) && /작성|기재|까지|가능|함께|반드시|꼭|필수|첨부/.test(l) && !/제외될|수\s*있습니다/.test(l))
    .map((l) => l.replace(/^※\s*/, "").replace(/[.!]+$/, "").replace(/\s*(?:해|하여)?\s*주(?:세요|시기\s*바랍니다|십시오|시면\b.*|시면.*)$/, "").replace(/(\S)\s*(?:합니다|입니다)[.!]?$/, "$1").replace(/[.!]+$/, "").replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 4 && l.length <= 60);
  if (notes.length) memo.push(...notes.slice(0, 4));
  return { title, place, time, memo, optional };
}

/* ===== 날짜가 여러 줄에 있는 일정 안내 → 줄마다 할 일 / "1) 항목 : 날짜" 일정표 ===== */

// 섞인 일정 쪽지 나누기(수정 86): 제목 줄 없이 모든 줄이 날짜 있는 일정이면 "다른 일이 섞인 목록"으로 보고,
// 같은 낱말(반편성·일람표 …)이 겹치는 줄끼리 묶음, 겹치지 않는 줄은 따로. 제목 줄이 있는 쪽지(성적 처리 일정 안내 …)는
// 한 업무로 보고 지금처럼 한 묶음. 나눌 것이 없으면 null.
const GSTOP = new Set("자료 파일 제출 보내기 점검 논의 최종 검토 확인 입력 준비 배부 작성 회의 협의 모임 안내 관련 및 후 전 등 학생 선생님 즐거운 오늘 내일 각 반 학년 결과 계획 운영 실시 진행".split(" "));
function gtokens(title) {
  return [...new Set(String(title).split(/[\s,·/]+/).map((w) => w.replace(/[^가-힣A-Za-z0-9]/g, "").replace(/(?:을|를|이|가|은|는|의|와|과|도|로|으로|에|에서|까지|부터)$/, ""))
    .filter((w) => /[가-힣]{2,}/.test(w) && !GSTOP.has(w)))];
}
function groupSteps(lines, steps) {
  const dated = lines.filter((l) => /[0-9]{1,2}\s*월\s*[0-9]{1,2}\s*일|(?<![0-9])[0-9]{1,2}\s*\/\s*[0-9]{1,2}(?![0-9])/.test(l)).length;
  if (dated < lines.length || steps.length < 2) return null;
  const toks = steps.map((s) => gtokens(s.title));
  const cnt = new Map(); toks.forEach((ts) => ts.forEach((w) => cnt.set(w, (cnt.get(w) || 0) + 1)));
  const topicOf = (ts) => ts.find((w) => cnt.get(w) >= 2) || null;
  const out = [], byTopic = new Map();
  steps.forEach((s, i) => {
    const tp = topicOf(toks[i]);
    if (!tp) { out.push({ title: s.title, steps: [s], single: true }); return; }
    if (!byTopic.has(tp)) { const g = { title: tp, steps: [] }; byTopic.set(tp, g); out.push(g); }
    byTopic.get(tp).steps.push(s);
  });
  for (const g of out) if (!g.single && g.steps.length === 1) { g.single = true; g.title = g.steps[0].title; }
  return out.length >= 2 ? out : null;
}

// 일정 줄 하나를 제목·시각·장소·설명으로 나눈다(수정 86): "퇴근전까지 반편성 자료 .ssb파일 4반 부장님께 보내기" →
// 제목 "반편성 자료 .ssb파일 보내기", 설명 "4반 부장님께 · 퇴근 전까지". 괄호 안(겹 괄호도)은 설명으로, "-->"·"--" 뒤는 설명으로.
const ROOMS = "연구실|교무실|행정실|보건실|회의실|협의실|과학실|컴퓨터실|도서실|도서관|강당|체육관|방송실|상담실|교장실|교감실|급식실|시청각실|교실";
export function stepParts(text) {
  let t = " " + String(text || "").replace(/^\s*[0-9]+\s*[.)]\s*/, "") + " ";
  const notes = [], p2 = [];
  // 괄호(겹 괄호 포함): 바깥 괄호째 떼어 설명으로. 요일 "(화)" 는 버림
  { let out = "", depth = 0, cur = "";
    for (const ch of t) {
      if (ch === "(" || ch === "（") { if (depth++) cur += "("; continue; }
      if ((ch === ")" || ch === "）") && depth) { if (--depth) cur += ")"; else { const x = cur.trim(); if (x && !/^[일월화수목금토]$/.test(x)) p2.push(x); cur = ""; out += " "; } continue; }
      if (depth) cur += ch; else out += ch;
    }
    t = out + (depth ? " " + cur : ""); }
  // 화살표·이중 줄표 뒤는 설명
  const parts = t.split(/\s*(?:-{2,}>?|={1,2}>|→|⇒|->)\s*/);
  t = " " + parts[0] + " ";
  // 시각: "1시 40분", "3시까지", "오후 2시 반", "14:00" — 오전·오후가 없으면 1~6시는 오후(학교 일과)
  let time = null;
  const tm = t.match(/(오전|오후)?\s*([0-9]{1,2})\s*시\s*(?:([0-9]{1,2})\s*분|반)?(?:\s*(?:까지|부터|에))?|(?<![0-9])([01]?[0-9]|2[0-3]):([0-5][0-9])(?:\s*(?:까지|부터|에))?/);
  if (tm) {
    let h, mi;
    if (tm[2]) { h = +tm[2]; mi = tm[3] ? +tm[3] : /반/.test(tm[0]) ? 30 : 0; if (tm[1] === "오후" ? h < 12 : !tm[1] && h >= 1 && h <= 6) h += 12; }
    else { h = +tm[4]; mi = +tm[5]; }
    if (h <= 23 && mi <= 59) { time = `${pad(h)}:${pad(mi)}`; t = t.replace(tm[0], " "); }
  }
  // 일과 표현: "퇴근 전까지", "일과 마치고", "방과 후"
  const dm = t.match(/(퇴근\s*(?:시간\s*)?전|일과\s*(?:후|마치고|끝나고|중)|방과\s*후|점심\s*시간|아침\s*시간|오전\s*중|오후\s*중)(\s*까지)?/);
  if (dm) { notes.push(dm[0].replace(/\s+/g, "").replace(/^퇴근전/, "퇴근 전").replace(/^일과/, "일과 ").replace(/^방과후/, "방과 후").replace(/(오전|오후)중/, "$1 중").replace(/점심시간/, "점심시간").trim()); t = t.replace(dm[0], " "); }
  // 받는 사람: "4반 부장님께", "담당자에게"
  const rm = t.match(/\s((?:[0-9]+\s*(?:반|학년)\s*)?[가-힣]*(?:님께|에게|한테))(?=\s)/);
  if (rm) { notes.unshift(rm[1].replace(/\s+/g, " ").trim()); t = t.replace(rm[1], " "); }
  // 장소: "연구실로", "교무실에"
  let place = null, toRoom = false;
  const pm = t.match(new RegExp(`\\s((?:[0-9]+\\s*-\\s*[0-9]+\\s*)?(?:${ROOMS}))(로|으로|에|에서)?(?=\\s)`));
  if (pm) { place = pm[1].replace(/\s+/g, ""); toRoom = !pm[2] || /로/.test(pm[2]); t = t.replace(pm[0], " "); }
  for (const x of parts.slice(1)) if (x.trim()) notes.push(x.trim());
  for (const p of p2) {   // "(5-4)" 같은 교실 번호는 장소로
    if (!place && (/^[0-9]+\s*-\s*[0-9]+(?:\s*교실)?$/.test(p) || new RegExp(`^(?:[0-9가-힣]+\\s*)?(?:${ROOMS})$`).test(p))) place = p.replace(/\s+/g, "");
    else notes.push(p);
  }
  let title = t.replace(/^\s*(?:까지|에|은|는|:|：)\s*/, "").replace(/\s*[:：]\s*/g, " ").replace(/\s*까지\s*/g, " ").replace(/\s+/g, " ").trim();
  title = title.replace(/^[,·\-–~\s]+|[,·\-–~\s]+$/g, "").trim();
  if (place && toRoom && title && !/제출|보내|내기|입력|배부|회신|등록|신청|작성|논의|회의|점검|모임|협의|연수/.test(title)) title += " 제출";
  return { title: title || String(text || "").trim(), time, place, notes: notes.filter(Boolean), parens: p2 };
}
const MINE = /신청|제출|입력|이의|회신|참석|작성|등록|점검|평가회|연수|협의/;
const NOT_MINE = /선정|공개|보고|위원회|심의|발표|결과/;
export function readPlan(text, today = new Date()) {
  const src = String(text || "");
  const lines = src.split(/\r?\n/);
  const DT = /(?:([0-9]{1,2})\s*월\s*)?([0-9]{1,2})\s*일(?:\s*[(（]\s*[일월화수목금토]\s*[)）])?/g;
  const DS = /(?<![0-9./])(1[0-2]|0?[1-9])\s*\/\s*(3[01]|[12][0-9]|0?[1-9])(?![0-9./])(?:\s*[(（]\s*[일월화수목금토]\s*[)）])?/g;
  const t0 = day0(today);
  let lastMonth = null;
  const rows = [];
  for (const raw of lines) {
    const line = raw.trim(); if (!line) continue;
    // "12월 16일" 과 "12/16(수)" 둘 다 읽는다(수정 32)
    const ds = [...line.matchAll(DT), ...[...line.matchAll(DS)].map((d) => [d[0], d[1], d[2]])].sort((x, y) => line.indexOf(x[0]) - line.indexOf(y[0]));
    if (!ds.length) continue;
    if (/주시면|부탁|감사|바랍니다|드립니다|드려요|주세요/.test(line)) continue;   // 당부 문장은 일정 줄이 아님
    const dates = [];
    for (const d of ds) {
      const mo = d[1] ? +d[1] : lastMonth; if (!mo) continue;
      lastMonth = mo;
      const y = pickYear(mo, +d[2], today, null); if (!y || !valid(y, mo, +d[2])) continue;
      dates.push(ymd(new Date(y, mo - 1, +d[2])));
    }
    if (!dates.length) continue;
    const tbl = line.match(/^[0-9]+\)\s*([^:：]+?)\s*[:：]\s*(.+)$/);
    let label, rest = line.replace(DT, " ").replace(DS, " ");
    if (tbl) { label = tbl[1].trim(); rest = tbl[2].replace(DT, " ").replace(DS, " "); }
    const sp = stepParts(rest);   // 시각·장소·받는 사람·괄호 설명은 제목에서 빼서 따로(수정 86)
    if (!tbl) label = sp.title.replace(/최종\s*수정하여\s*/, "").replace(/\s*(?:입니다|합니다|운영\s*전에.*|바랍니다)[.\s]*$/, "")
      .replace(/(?:은|는)\s*$/, "").replace(/[~\-–\s]+(?:까지)?\s*$/, "").replace(/[~\-–\s]+$/, "").replace(/^[~\-–\s]+/, "").replace(/\s+/g, " ").trim();
    const paren = sp.parens[0] || "";
    const place = sp.place || (/바구니|실(?:로|에)?\s*(?:제출)?$|책상|층|함$/.test(paren) ? paren.replace(/로\s*제출$/, "").trim() : "");
    const time = sp.time;
    const note = sp.notes.filter((x) => x !== place).join(" · ");
    rows.push({ label, from: dates[0], due: dates[dates.length - 1], time, place, note, table: !!tbl, mine: MINE.test(label) && !NOT_MINE.test(label), past: parseYmd(dates[dates.length - 1]) < t0 });
  }
  const table = rows.filter((r) => r.table);
  if (table.length >= 2) return { mode: "table", rows: table };
  const list = rows.filter((r) => r.label.length >= 2 && r.label.length <= 50 && !r.past);
  if (list.length >= 3) return { mode: "list", rows: list };
  return { mode: "", rows: [] };
}
export const _fmtMd = (v) => { const [, m, d] = v.split("-").map(Number); return `${m}/${d}`; };

/* ===== 쪽지 속 링크: 제출·설문 주소를 찾아 바로 가는 단추로 ===== */
export function findLinks(text) {
  const src = String(text || ""), out = [];
  const re = /\b((?:https?:\/\/|www\.)[^\s<>"'`]+)/gi; let m;
  while ((m = re.exec(src))) {
    let url = m[1].replace(/[.,;:!?)\]}>'"…~]+$/, "");
    if (/^www\./i.test(url)) url = "https://" + url;
    if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(url) || out.some((x) => x.url === url)) continue;
    const a = src.lastIndexOf("\n", m.index) + 1, b = src.indexOf("\n", m.index);
    const near = src.slice(Math.max(0, a - 1 - 80), b < 0 ? undefined : b) ;
    const line = src.slice(a, b < 0 ? undefined : b);
    const ctx = line.replace(m[1], "").trim().length < 4 ? near : line; // 주소만 있는 줄이면 바로 윗줄을 본다
    const label = (/설문|응답|투표/.test(ctx) || /forms\.gle|docs\.google\.com\/forms|form\.office|survey/i.test(url)) && !/제출|입력|업로드/.test(ctx) ? "설문하러 가기"
      : /제출|입력|업로드|올려|탑재/.test(ctx) ? "제출하러 가기" : /신청|접수/.test(ctx) ? "신청하러 가기"
      : /연수|강의|영상|youtu/i.test(ctx + url) ? "보러 가기" : "링크 열기";
    let host = ""; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { continue; }
    out.push({ url, label, host });
    if (out.length >= 5) break;
  }
  return out;
}
