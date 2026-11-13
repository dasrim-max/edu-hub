// 배포용 폴더(dist)를 만든다: 한 사이트·경로 통합. Netlify는 이 dist만 올린다.
//   apps/portal → /   apps/padlet → /padlet   apps/weather → /games/weather   apps/poll → /poll
//   apps/sample → /sample   packages/shared → /shared
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";

const MAP = [
  ["apps/portal", "dist"],
  ["apps/padlet", "dist/padlet"],
  ["apps/weather", "dist/games/weather"],
  ["apps/poll", "dist/poll"],
  ["apps/sample", "dist/sample"],
  ["packages/shared", "dist/shared"],
];
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
for (const [src, dst] of MAP) {
  if (!existsSync(src)) continue;
  cpSync(src, dst, { recursive: true, filter: (p) => !p.endsWith(".gitkeep") && !/\.test\.m?js$/.test(p) });
}
console.log("dist 생성 완료");
