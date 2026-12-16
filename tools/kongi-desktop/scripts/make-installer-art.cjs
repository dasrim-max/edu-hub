// 설치 화면 그림(왼쪽 세로 그림 164×314: 기본 봇 '강낭콩 콩이', 2026-12-16 전에는 쪽지 유령)을 build/installer-side.bmp 로 만든다.
// 봇 그림은 tools/kongi/index.html 의 svg.kbean 을 그대로 쓴다. 그림을 바꿀 때만 다시 돌린다.
//   node scripts/make-installer-art.cjs
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
(async () => {
  const html = fs.readFileSync(path.join(__dirname, "../../kongi/index.html"), "utf8");
  const s = html.indexOf('<svg class="kbean beanbot"'), e = html.indexOf("</svg>", s) + 6;
  const svg = html.slice(s, e).replace(' style="display:none"', "").replace(/<path class="g-blink"[^>]*\/>/, "").replace(/<path class="g-mo"[^>]*\/>/, "");
  const page = `<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;width:164px;height:314px;overflow:hidden}
    body{background:linear-gradient(#f1f9e6,#d9efbf);display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:sans-serif}
    svg{width:132px;height:132px}
    b{margin-top:14px;font-size:19px;color:#3f6b23}
    small{margin-top:6px;font-size:12px;color:#5c7a45}
  </style>${svg}<b>할 일 콩이</b><small>선생님 화면의 할 일 친구</small>`;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 164, height: 314 } });
  await p.setContent(page); const png = path.join(__dirname, "../build/installer-side.png");
  await p.screenshot({ path: png }); await b.close();
  execFileSync("python3", ["-c", `from PIL import Image;Image.open("${png}").convert("RGB").save("${png.replace(".png", ".bmp")}")`]);
  fs.unlinkSync(png);
})();
