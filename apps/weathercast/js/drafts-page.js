// 시안 확인용 화면 동작(시안을 고르면 이 파일과 drafts.html, drafts.js 는 지운다)
import { W, H } from "./art.js";
import { WEATHERS, defaultState } from "./data.js";
import { drawNewsroom, drawForecast, demoPerson } from "./drafts.js";

const st = defaultState();
Object.assign(st.setup, { news: "튼튼 뉴스", caster: "김민준" });
Object.assign(st.forecast, { region: "서울", weather: "snow", tmin: "-2", tmax: "4", rain: "60", dust: "보통", wind: "보통", humid: "55", tweather: "partly", ttmin: "-4", ttmax: "3" });
const caches = { A: new Map(), B: new Map(), C: new Map() };
const box = document.querySelector("[data-dr-weather]");
for (const id of ["sunny", "rain", "snow", "cloudy"]) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "wc-chip"; b.dataset.v = id; b.textContent = WEATHERS.find((w) => w.id === id).label;
  b.addEventListener("click", () => { st.forecast.weather = id; paintChips(); });
  box.append(b);
}
const paintChips = () => [...box.children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === st.forecast.weather)));
paintChips();

await document.fonts.load('900 40px "CookieRun"').catch(() => {});
const t0 = performance.now();
function frame() {
  const t = (performance.now() - t0) / 1000;
  for (const sec of document.querySelectorAll("[data-draft]")) {
    const v = sec.dataset.draft;
    for (const c of sec.querySelectorAll("canvas")) {
      if (c.width !== 960) { c.width = 960; c.height = 540; }
      const ctx = c.getContext("2d");
      ctx.setTransform(960 / W, 0, 0, 540 / H, 0, 0);
      if (c.dataset.scene === "room") drawNewsroom(ctx, v, st, (x) => demoPerson(x, W / 2, 0.95), caches[v]);
      else drawForecast(ctx, v, st, t, (x) => demoPerson(x, 1000, 0.9), caches[v]);
    }
  }
  setTimeout(() => requestAnimationFrame(frame), 120);
}
frame();
