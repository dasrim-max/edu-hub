// 배포 전 비밀 값 점검: 문제가 있으면 종료 코드 1로 배포(빌드)를 실패시킨다.
// 1) 저장소 파일에 service_role 키·sb_secret_ 키가 들어 있는지
// 2) 브라우저에 노출되는 VITE_ 변수 이름에 SERVICE/SECRET이 들어 있는지
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SKIP = new Set([".git", "node_modules", ".netlify", "dist", ".apps-cache"]);
const problems = [];

function decodeJwtRole(token) {
  try {
    const payload = token.split(".")[1];
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).role;
  } catch { return null; }
}

function scan(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { scan(p); continue; }
    if (st.size > 2_000_000 || p.endsWith("check-secrets.mjs")) continue;
    let text;
    try { text = readFileSync(p, "utf8"); } catch { continue; }
    if (/sb_secret_[A-Za-z0-9_-]{10,}/.test(text)) problems.push(`${p}: sb_secret_ 키 발견`);
    for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g)) {
      if (decodeJwtRole(m[0]) === "service_role") problems.push(`${p}: service_role 키 발견`);
    }
  }
}
scan(process.cwd());

for (const key of Object.keys(process.env)) {
  if (/^(VITE|PUBLIC|NEXT_PUBLIC)_.*(SERVICE|SECRET|HMAC)/i.test(key))
    problems.push(`환경변수 ${key}: 브라우저에 노출되는 접두어(VITE_ 등)에 비밀 값 이름을 쓰면 안 됩니다`);
}

if (problems.length) {
  console.error("비밀 값 점검 실패:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log("비밀 값 점검 통과");
