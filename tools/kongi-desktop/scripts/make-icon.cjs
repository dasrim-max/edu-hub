// 콩이 아이콘(kongi.js 의 drawIcon 과 같은 그림)을 build/icon.png · icon.ico 로 만든다. 그림을 바꿀 때만 다시 돌린다.
//   node scripts/make-icon.cjs && python3 scripts/png2ico.py
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
(async () => {
  const src = fs.readFileSync(path.join(__dirname, "../../kongi/kongi.js"), "utf8");
  const fn = src.slice(src.indexOf("function drawIcon("), src.indexOf("// 나눠 주는 링크"));
  const b = await chromium.launch(); const p = await b.newPage();
  const url = await p.evaluate(`(() => { ${fn.trim()}\n return drawIcon(256); })()`);
  fs.writeFileSync(path.join(__dirname, "../build/icon.png"), Buffer.from(url.split(",")[1], "base64"));
  await b.close();
})();
