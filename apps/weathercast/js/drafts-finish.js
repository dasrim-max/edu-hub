// 시안 확인용(drafts-finish.html): 고른 시안만 보이고, 영상 자리에는 시작 화면 그림을 그린다. 시안을 고르면 지운다.
import { W, H, drawTitleCard } from "./art.js";
import { defaultState } from "./data.js";

const v = (new URLSearchParams(location.search).get("v") || "A").toUpperCase();
document.querySelector(`[data-dr="${v}"]`)?.removeAttribute("hidden");
document.querySelector("[data-dr-name]").textContent = `시안 ${v}`;
const st = defaultState();
Object.assign(st.setup, { news: "튼튼 뉴스", caster: "김민준" });
Object.assign(st.forecast, { region: "서울", weather: "snow" });
await document.fonts.load('900 40px "CookieRun"').catch(() => {});
for (const c of document.querySelectorAll("[data-dr-canvas]")) {
  c.width = 960; c.height = 540;
  const ctx = c.getContext("2d");
  ctx.scale(960 / W, 540 / H);
  drawTitleCard(ctx, st, 1, 1);
}
