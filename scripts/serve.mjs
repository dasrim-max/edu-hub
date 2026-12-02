// 로컬 확인용 정적 파일 서버 (Node 기본 모듈만 씀, 설치할 것 없음). 배포에는 쓰지 않는다.
//   node scripts/serve.mjs            → dist 를 이 컴퓨터에서만 (http://localhost:8080/)
//   node scripts/serve.mjs --lan      → 같은 와이파이의 휴대폰·태블릿에서도 열림 (주소는 실행하면 보임)
//   --port 9000 으로 포트를 바꾼다. 먼저 node scripts/build-site.mjs 로 dist 를 만든다.
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { join, normalize, extname, resolve, sep } from "node:path";
import { networkInterfaces } from "node:os";

const args = process.argv.slice(2);
const lan = args.includes("--lan");
const portArg = args.indexOf("--port");
const port = Number(portArg >= 0 ? args[portArg + 1] : 8080);
const root = resolve("dist");

if (!existsSync(join(root, "index.html"))) {
  console.error("dist 폴더가 없습니다. 먼저 node scripts/build-site.mjs 를 실행하세요.");
  process.exit(1);
}

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".mp4": "video/mp4", ".webm": "video/webm", ".txt": "text/plain; charset=utf-8",
};
// netlify.toml 과 같은 보안 머리글
const HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cache-Control": "no-store",
};

createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  let path;
  try { path = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
  let file = normalize(join(root, path));
  if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  try {
    let st = statSync(file);
    if (st.isDirectory()) {
      if (!path.endsWith("/")) { res.writeHead(301, { Location: url.pathname + "/" + url.search }).end(); return; }
      file = join(file, "index.html");
      st = statSync(file);
    }
    res.writeHead(200, { ...HEADERS, "Content-Type": TYPES[extname(file).toLowerCase()] || "application/octet-stream", "Content-Length": st.size });
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404, { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" }).end("404 Not Found");
  }
}).on("error", (e) => {
  console.error(e.code === "EADDRINUSE" ? `${port}번 포트를 이미 쓰고 있습니다. --port 로 다른 번호를 주세요.` : e.message);
  process.exit(1);
}).listen(port, lan ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`이 컴퓨터:  http://localhost:${port}/`);
  if (!lan) return;
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === "IPv4" && !a.internal) console.log(`같은 와이파이: http://${a.address}:${port}/`);
    }
  }
  console.log("(휴대폰에서 안 열리면 Windows 방화벽에서 Node.js 를 '개인 네트워크' 로 허용하세요)");
});
