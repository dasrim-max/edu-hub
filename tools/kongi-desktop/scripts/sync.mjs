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
  .replace("<meta charset=\"utf-8\">", "<meta charset=\"utf-8\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' data: blob: file:; media-src 'self' blob: mediastream:\">");
// 프로그램 전용(학급 수합 트래커)과 QR 라이브러리(이 PC 안에서만, 인터넷 없이)
fs.mkdirSync(path.join(dst, "vendor"), { recursive: true });
fs.copyFileSync(path.join(here, "../node_modules/qrcode-generator/qrcode.js"), path.join(dst, "vendor/qrcode.js"));
fs.copyFileSync(path.join(here, "../node_modules/jsqr/dist/jsQR.js"), path.join(dst, "vendor/jsQR.js"));
fs.copyFileSync(path.join(here, "../node_modules/fflate/umd/index.js"), path.join(dst, "vendor/fflate.js"));
// 말로 체크 음성 인식(Vosk WASM, Apache 2.0) — 말로 체크를 처음 켤 때만 불러옴
// 화면 보안 규칙(CSP)을 낮추지 않게, 라이브러리 안에 묻힌 작업자(worker, eval 을 씀)를 별도 파일로 꺼내 그 파일로 띄운다
{
  let vk = fs.readFileSync(path.join(here, "../node_modules/vosk-browser/dist/vosk.js"), "utf8");
  const m = vk.match(/WorkerFactory = createBase64WorkerFactory\('([^']+)'[^;]*;/);
  if (!m) throw new Error("vosk.js 작업자 코드를 못 찾음");
  const src = Buffer.from(m[1], "base64").toString("utf8");
  // 모델은 이미 이 컴퓨터 파일에 있으므로 브라우저 저장소(IndexedDB)에 한 벌 더 두지 않는다(파일 주소 작업자에서는 막히기도 함)
  let wk = src.substring(src.indexOf("\n", 10) + 1);
  const n0 = wk.length;
  wk = wk.replace("this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);", "").replace(/return this\.Vosk\.syncFilesystem\((true|false)\);/g, "return Promise.resolve();");
  if (wk.length === n0 || /return this\.Vosk\.syncFilesystem\(/.test(wk)) throw new Error("vosk 작업자 저장소 코드를 못 찾음");
  fs.writeFileSync(path.join(dst, "vendor/vosk-worker.js"), wk);
  vk = vk.replace(m[0], 'WorkerFactory = function (options) { return new Worker(new URL("vendor/vosk-worker.js", location.href), options); };');
  fs.writeFileSync(path.join(dst, "vendor/vosk.js"), vk);
}
// 쿠키런 글꼴(프로그램 화면 글꼴, 쌤허브와 같은 파일)
fs.mkdirSync(path.join(dst, "fonts"), { recursive: true });
for (const w of ["Regular", "Bold", "Black"]) fs.copyFileSync(path.join(here, "../../../packages/shared/ui/fonts", `CookieRun-${w}.woff2`), path.join(dst, "fonts", `CookieRun-${w}.woff2`));
// 📱 폰 · 동기화: 잠그기 규칙은 쌤허브 콩이 메모와 같은 파일을 그대로 씀
// (프로그램 화면은 file:// 이라 ES 모듈 대신 일반 스크립트로: export 만 떼고 window.kcrypto 로 내보냄. 내용은 같음)
{
  const kc = fs.readFileSync(path.join(here, "../../../apps/kongi-memo/js/kcrypto.js"), "utf8");
  const names = [...kc.matchAll(/^export\s+(?:async\s+)?(?:function|const)\s+([A-Za-z0-9_]+)/gm)].map((m) => m[1]);
  if (!names.includes("seal") || !names.includes("keyFromRecoveryCode")) throw new Error("kcrypto.js 내보내기를 못 찾음");
  fs.writeFileSync(path.join(dst, "vendor/kcrypto.js"), "(() => {\n" + kc.replace(/^export\s+/gm, "") + `\nwindow.kcrypto = { ${names.join(", ")} };\n})();\n`);
}
for (const f of ["collect.js", "collect.css", "group.css", "hwpx.js", "sync.js", "group.js", "files.js", "clip.js", "update.js"]) fs.copyFileSync(path.join(here, "../src", f), path.join(dst, f));
html = html.replace("</head>", '<link rel="stylesheet" href="collect.css">\n<link rel="stylesheet" href="group.css">\n</head>')
  .replace(/(<script src="kongi\.js[^"]*"><\/script>)/, '$1\n<script src="vendor/qrcode.js"></script>\n<script src="vendor/jsQR.js"></script>\n<script src="vendor/fflate.js"></script>\n<script src="hwpx.js"></script>\n<script src="collect.js"></script>\n<script src="vendor/kcrypto.js"></script>\n<script src="sync.js"></script>\n<script src="group.js"></script>\n<script src="files.js"></script>\n<script src="clip.js"></script>\n<script src="update.js"></script>');
if (!html.includes('src="collect.js"')) throw new Error("index.html 에서 kongi.js 줄을 못 찾음");
fs.writeFileSync(path.join(dst, "index.html"), html);
console.log("app/ ←", src);
