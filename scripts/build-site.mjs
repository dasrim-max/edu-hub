// 배포용 폴더(dist)를 만든다: 한 사이트·경로 통합.
//   apps/portal → /   packages/shared → /shared   (이 저장소 안의 앱: weathercast 기상캐스터 스튜디오, kongi-memo 콩이 메모 등)
//   apps.external.json 에 적힌 앱은 앱별 저장소를 내려받아 합친다 (예: weather → /games/weather)
// 앱 저장소가 비공개면 빌드 환경 변수 APPS_GITHUB_TOKEN(읽기 전용 토큰)이 필요하다.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const MAP = [
  ["apps/portal", "dist"],
  ["apps/padlet", "dist/padlet"],
  ["apps/poll", "dist/poll"],
  ["apps/sample", "dist/sample"],
  ["apps/weathercast", "dist/weathercast"],
  ["apps/kongi-memo", "dist/kongi-memo"],
  // 콩이 메모(폰)는 PC 할 일 콩이와 같은 한 줄 읽기 코드를 쓴다(원본은 tools/kongi)
  ["tools/kongi/deadline.mjs", "dist/kongi-memo/js/deadline.mjs"],
  ["tools/kongi/quick.mjs", "dist/kongi-memo/js/quick.mjs"],
  ["packages/shared", "dist/shared"],
];
const keep = (p) => !p.endsWith(".gitkeep") && !/\.test\.m?js$/.test(p);

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
for (const [src, dst] of MAP) {
  if (!existsSync(src)) continue;
  cpSync(src, dst, { recursive: true, filter: keep });
}

const CACHE = ".apps-cache";
const ext = existsSync("apps.external.json") ? JSON.parse(readFileSync("apps.external.json", "utf8")).apps ?? [] : [];
const token = process.env.APPS_GITHUB_TOKEN;
rmSync(CACHE, { recursive: true, force: true });
for (const app of ext) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(app.slug) || !/^[\w.-]+\/[\w.-]+$/.test(app.repo) || !/^[\w./-]+$/.test(app.ref) ||
      !/^[\w.-]+$/.test(app.site) || !/^dist\/[\w/-]+$/.test(app.dest)) {
    throw new Error(`apps.external.json: ${app.slug} 항목의 형식이 올바르지 않습니다`);
  }
  const dir = join(CACHE, app.slug);
  const url = `https://${token ? `x-access-token:${token}@` : ""}github.com/${app.repo}.git`;
  const fallback = existsSync(join("apps", app.slug));
  try {
    execFileSync("git", ["clone", "--depth", "1", "--branch", app.ref, url, dir], { stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    // 토큰이 오류 글에 섞이지 않도록 주소는 출력하지 않는다
    if (fallback) { console.warn(`⚠️ ${app.slug}: 앱 저장소(${app.repo})를 가져오지 못해 내장 사본을 씁니다.`); continue; }
    throw new Error(`${app.slug}: 앱 저장소(${app.repo})를 가져오지 못했습니다. 저장소 이름·공개 여부·APPS_GITHUB_TOKEN을 확인하세요.`);
  }
  const from = join(dir, app.site);
  if (!existsSync(join(from, "index.html"))) throw new Error(`${app.slug}: ${app.site}/index.html 이 없습니다`);
  rmSync(app.dest, { recursive: true, force: true });
  cpSync(from, app.dest, { recursive: true, filter: keep });
  const sha = execFileSync("git", ["-C", dir, "rev-parse", "--short", "HEAD"]).toString().trim();
  console.log(`✔ ${app.slug} ← ${app.repo}@${sha}`);
}
rmSync(CACHE, { recursive: true, force: true });
console.log("dist 생성 완료");

// 화면 코드 문법 점검(포털·공통·앱 저장소 모두). 오류가 있으면 빌드를 멈춰 깨진 화면이 배포되지 않게 한다 → scripts/check-syntax.mjs
execFileSync(process.execPath, ["--experimental-vm-modules", "--no-warnings", "scripts/check-syntax.mjs", "dist"], { stdio: "inherit" });
