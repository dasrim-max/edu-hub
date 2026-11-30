// 기상캐스터 스튜디오: 고정 목록(날씨 종류, 스튜디오, 입력 칸 제한)과 입력값 정리.

export const APP_SLUG = "weathercast";
export const APP_NAME = "기상캐스터 스튜디오";
export const APP_VERSION = "2.2";   // v1.0 2026-11-24 교사 확정 → v1.1 앱으로 설치 단추 → v1.2 장면 저장·파일 이름·불러와 합치기 → v1.3 장면별 보기 → v1.4 흐르는 자막 → v1.5 바탕 없는 가운데 자막 → v1.6 자막 멈추기·흐르기(헤드라인 띠) → v1.7 자막 띠 낮게·반투명 → v1.8 자막 띠 가로 2/3 → v1.9 자막 가운데·생활정보/긴급뉴스 → v2.0 자막 흐르기 오른쪽→왼쪽 (2026-11-25 교사 지정). 버전은 교사가 지정할 때만 올린다 → v2.1 공통 입구(initApp)·이 기기 저장(local) (2026-11-26) → v2.2 배경 사용/미사용·태블릿 한 화면 배치 (2026-11-30 교사 지정)

/** 날씨 종류. 날씨 자료(오늘·내일 날씨)와 시민 인터뷰 거리 배경이 같은 목록을 쓴다 */
export const WEATHERS = [
  { id: "sunny",   label: "맑음" },
  { id: "partly",  label: "구름 조금" },
  { id: "cloudy",  label: "흐림" },
  { id: "rain",    label: "비" },
  { id: "heavy",   label: "폭우" },
  { id: "storm",   label: "천둥번개" },
  { id: "snow",    label: "눈" },
  { id: "fog",     label: "안개" },
  { id: "dust",    label: "미세먼지" },
  { id: "wind",    label: "강풍" },
  { id: "hot",     label: "폭염" },
  { id: "cold",    label: "한파" },
  { id: "rainbow", label: "비 갠 뒤" },
];
export const weatherLabel = (id) => (WEATHERS.find((w) => w.id === id) || WEATHERS[0]).label;

/** 뉴스룸 5가지 색(그림은 broadcast.js) */
export const STUDIOS = [
  { id: 1, label: "블루 뉴스룸" },
  { id: 2, label: "나이트 뉴스룸" },
  { id: 3, label: "퍼플 뉴스룸" },
  { id: 4, label: "레드 뉴스룸" },
  { id: 5, label: "그린 뉴스룸" },
];

export const DUST = ["좋음", "보통", "나쁨", "매우 나쁨"];
export const WIND = ["약함", "보통", "강함"];

/** 장면 3개. 시민 인터뷰는 "기자 인터뷰 넣기"를 켰을 때만 */
export const SCENES = [
  { id: "studio",    no: 1, label: "스튜디오",   hint: "기상캐스터가 인사하고 오늘 날씨를 소개해요." },
  { id: "board",     no: 2, label: "날씨 정보",  hint: "뒤 화면의 날씨 자료를 보며 자세히 알려 줘요." },
  { id: "interview", no: 3, label: "시민 인터뷰", hint: "기자가 거리에서 시민에게 날씨를 물어봐요." },
];

export const MAX = { name: 12, news: 12, region: 12, tip: 40, caption: 40 };
export const MAX_CLIP_SEC = 120;   // 장면 하나 최대 2분

/** 화질: 촬영 화면·장면 녹화·카메라 해상도와 완성 영상 크기. h = 세로 화소(16:9 영상은 가로 = h×16/9)
 *  clip = 장면 녹화 비트레이트, out = 완성 영상(합치기) 비트레이트, mbPerMin = 완성 영상 1분 크기(대략) */
export const QUALITIES = {
  low:  { h: 360,  label: "낮음", sub: "360p", clip: 1_200_000, out: 800_000,   mbPerMin: 7 },
  mid:  { h: 720,  label: "중간", sub: "720p", clip: 3_500_000, out: 2_500_000, mbPerMin: 20 },
  high: { h: 1080, label: "높음", sub: "1080p", clip: 7_000_000, out: 5_000_000, mbPerMin: 40 },
};
export const qualityOf = (k) => QUALITIES[k] || QUALITIES.mid;

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function defaultState() {
  return {
    // bg: 장면 배경. 스튜디오 "theme"(뉴스룸 그림) | "photo"(내 사진), 날씨 안내 "auto"(날씨에 따라) | "photo"
    // camera·prompter: 카메라 감독·프롬프터 이름(영상 마지막 '함께한 사람들'에만 나옴)
    setup: { news: "", caster: "", camera: "", prompter: "", studio: 1, bg: "theme" },
    forecast: {
      region: "", date: today(), weather: "sunny", tmin: "", tmax: "", rain: "", dust: "보통", wind: "약함", humid: "",
      tweather: "partly", ttmin: "", ttmax: "", tip: "", bg: "auto",
    },
    interview: { on: true, reporter: "", citizen: "", bg: "auto", effect: "none" },
    captions: { studio: "", board: "", interview: "" },
    // 장면 1은 데스크 가운데, 장면 2는 왼쪽 날씨 표 옆(오른쪽)
    // 장면마다: 서 있는 곳·크기·배경 사용(bg: true = 꾸민 배경 + 배경 지운 사람, false = 카메라 화면이 뒷배경)
    look: { studio: { pos: "center", size: "md", bg: true }, board: { pos: "right", size: "md", bg: true }, interview: { pos: "center", size: "md", bg: true } },
    v: 3,
    cutout: true,
    facing: "environment",   // 조별 촬영: 카메라 담당 학생이 뒤 카메라로 찍는다
    quality: "mid",          // 화질: low 360p / mid 720p / high 1080p
    captionPos: "bottom",    // 자막 세로 위치: top / middle / bottom
    captionMode: "stop",     // 자막 방식: stop(멈추기) / flow(흐르기)
    captionTag: "life",      // 자막 왼쪽 칸: life(생활정보) / urgent(긴급뉴스)
  };
}

const str = (v, n) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, n);
const num = (v, lo, hi) => {
  if (v === "" || v == null) return "";
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? String(Math.min(hi, Math.max(lo, x))) : "";
};
const pick = (v, list, d) => (list.includes(v) ? v : d);
const WIDS = WEATHERS.map((w) => w.id);

/** 저장해 둔 값이나 입력값을 믿지 않고 모양을 맞춘다 */
export function cleanState(raw) {
  const d = defaultState();
  const r = raw && typeof raw === "object" ? raw : {};
  const s = r.setup || {}, f = r.forecast || {}, i = r.interview || {}, c = r.captions || {};
  const l = r.v >= 2 ? r.look || {} : {};   // 화면 배치가 바뀐 v2 전에 저장한 위치는 새 기본값으로
  return {
    setup: { news: str(s.news, MAX.news), caster: str(s.caster, MAX.name), camera: str(s.camera, MAX.name), prompter: str(s.prompter, MAX.name), studio: pick(Number(s.studio), [1, 2, 3, 4, 5], 1), bg: pick(s.bg, ["theme", "photo"], "theme") },
    forecast: {
      region: str(f.region, MAX.region), date: /^\d{4}-\d{2}-\d{2}$/.test(f.date || "") ? f.date : d.forecast.date,
      weather: pick(f.weather, WIDS, "sunny"), tmin: num(f.tmin, -40, 50), tmax: num(f.tmax, -40, 50),
      rain: num(f.rain, 0, 100), dust: pick(f.dust, DUST, "보통"), wind: pick(f.wind, WIND, "약함"), humid: num(f.humid, 0, 100),
      tweather: pick(f.tweather, WIDS, "partly"), ttmin: num(f.ttmin, -40, 50), ttmax: num(f.ttmax, -40, 50), tip: str(f.tip, MAX.tip),
      bg: pick(f.bg, ["auto", "photo"], "auto"),
    },
    interview: {
      on: true, reporter: str(i.reporter, MAX.name), citizen: str(i.citizen, MAX.name),
      bg: pick(i.bg, ["auto", "photo", ...WIDS], "auto"), effect: pick(i.effect, ["none", ...WIDS], "none"),
    },
    captions: { studio: str(c.studio, MAX.caption), board: str(c.board, MAX.caption), interview: str(c.interview, MAX.caption) },
    look: Object.fromEntries(["studio", "board", "interview"].map((k) => [k, {
      pos: pick(l[k]?.pos, ["left", "center", "right"], d.look[k].pos), size: pick(l[k]?.size, ["sm", "md", "lg"], d.look[k].size),
      bg: l[k]?.bg !== false,
    }])),
    cutout: r.cutout !== false,
    facing: pick(r.facing, ["environment", "user"], "environment"),
    quality: pick(r.quality, ["low", "mid", "high"], "mid"),
    // v3(뉴스 헤드라인 자막)부터 기본 위치는 아래. 그 전에 저장한 위치는 아래로
    captionPos: r.v >= 3 ? pick(r.captionPos, ["top", "middle", "bottom"], "bottom") : "bottom",
    captionMode: pick(r.captionMode, ["stop", "flow"], "stop"),
    captionTag: pick(r.captionTag, ["life", "urgent"], "life"),
    v: 3,
  };
}

/** 날짜 글자: 2026-11-23 → 11월 23일 (월) */
export function dateLabel(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${"일월화수목금토"[d.getDay()]})`;
}

/** 저장 파일 이름: 날씨예보_BBS_2026-11-23.mp4 (파일 이름에 못 쓰는 글자는 뺀다) */
export function fileName(news, ext) {
  return `${baseName(news)}.${ext}`;
}
/** 저장 파일 이름(확장자 없이). part = 장면 이름처럼 덧붙일 말 (예: "장면1_스튜디오") */
export function baseName(news, part = "") {
  const safe = cleanFileName(news).replace(/\s+/g, "").slice(0, 20);
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}_${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  return ["날씨예보", safe, part, stamp].filter(Boolean).join("_");
}
/** 학생이 적은 파일 이름에서 파일 이름에 못 쓰는 글자를 빼고 60자로 */
export const cleanFileName = (s) => String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "").replace(/\.(mp4|webm)$/i, "").trim().slice(0, 60);
