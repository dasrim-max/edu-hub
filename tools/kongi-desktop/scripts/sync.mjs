// tools/kongi(아티팩트 원본)의 화면 파일을 app/ 로 복사한다. 콩이 화면은 원본 한 곳에서만 고친다.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "../../kongi"), dst = path.join(here, "../app");
fs.rmSync(dst, { recursive: true, force: true });
fs.mkdirSync(path.join(dst, "img"), { recursive: true });
for (const f of ["kongi.js", "kongi.css", "deadline.js"]) fs.copyFileSync(path.join(src, f), path.join(dst, f));
for (const f of fs.readdirSync(path.join(src, "img"))) fs.copyFileSync(path.join(src, "img", f), path.join(dst, "img", f));
let html = fs.readFileSync(path.join(src, "index.html"), "utf8");
// 아티팩트 전용 줄을 빼고, 이 컴퓨터 파일만 읽게 막는다(CSP)
html = html.replace(/<script type="application\/json" id="claude-artifacts-manifest">[\s\S]*?<\/script>\n?/, "")
  .replace(/<meta name="claude:search"[^>]*>\n?/, "")
  .replace("<meta charset=\"utf-8\">", "<meta charset=\"utf-8\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' data: blob:\">");
fs.writeFileSync(path.join(dst, "index.html"), html);
console.log("app/ ←", src);
