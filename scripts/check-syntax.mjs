// 사이트 화면 코드(.js·.mjs) 문법 점검. 글 안의 따옴표 하나로 화면 전체가 멈추는 일을 배포 전에 막는다
// (2026-12-18: 동의 요약 글의 "별명으로" 때문에 동의 화면이 멈춤).
//   node --experimental-vm-modules scripts/check-syntax.mjs [폴더 …]   (기본: dist)
//   build-site.mjs 가 dist 를 만든 뒤 저절로 부른다 → 오류가 있으면 빌드가 실패하고, 실제 사이트는 바로 전 버전 그대로 남는다.
// 주의: `node --check 파일.js` 는 import 가 있는 파일의 문법 오류를 그냥 통과시킨다(Node 22). 그래서 모듈로 직접 읽어 본다.
// 모듈(import·export)로 읽히거나 일반 스크립트로 읽히면 통과. 둘 다 안 되면 오류. 파일을 실행하지는 않는다(읽기만).
import vm from "node:vm";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { spawnSync } from "node:child_process";

const SKIP = new Set(["node_modules", ".git", ".apps-cache"]);

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) yield* files(p);
    else if (/\.(m?js)$/.test(name)) yield p;
  }
}

/** 한 파일의 문법 오류 문구(없으면 null) */
export function syntaxError(code, file = "") {
  if (typeof vm.SourceTextModule !== "function") throw new Error("node --experimental-vm-modules 로 실행해 주세요");
  let moduleErr = null;
  try { new vm.SourceTextModule(code, { identifier: file }); return null; } catch (e) { moduleErr = e; }
  if (!/\.mjs$/.test(file)) {
    try { new vm.Script(code, { filename: file }); return null; } catch (e) {
      // import·export 가 있는 파일은 모듈 오류를, 아니면 일반 스크립트 오류를 알려 준다
      if (!/^\s*(import|export)\b/m.test(code)) return where(e, code, "commonjs");
    }
  }
  return where(moduleErr, code, "module");
}

/** 오류가 난 줄을 찾아 "줄 번호: 오류" 로(vm 은 줄 번호를 주지 않아, 오류가 난 파일만 node 로 한 번 더 읽어 줄 번호를 얻는다) */
function where(e, code, type) {
  const r = spawnSync(process.execPath, ["--check", `--input-type=${type}`], { input: code, encoding: "utf8" });
  const m = String(r.stderr || "").match(/\[stdin\]:(\d+)/);
  const line = m ? Number(m[1]) : null;
  const text = line ? (code.split("\n")[line - 1] || "").trim().slice(0, 120) : "";
  return `${line ? `${line}줄: ` : ""}${e.message}${text ? `\n      ${text}` : ""}`;
}

export function checkDirs(dirs) {
  const bad = [];
  let n = 0;
  for (const dir of dirs) for (const f of files(dir)) {
    n++;
    const err = syntaxError(readFileSync(f, "utf8"), f);
    if (err) bad.push(`  ✘ ${relative(".", f)} ${err}`);
  }
  return { n, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dirs = process.argv.slice(2);
  const { n, bad } = checkDirs(dirs.length ? dirs : ["dist"]);
  if (bad.length) {
    console.error(`화면 코드 문법 오류 ${bad.length}개(파일 ${n}개 중) — 고치기 전에는 배포하지 않습니다:\n${bad.join("\n")}`);
    console.error("흔한 원인: 큰따옴표(\") 글 안에 또 큰따옴표를 넣음 → 글 안에서는 ‘ ’ 또는 「 」 를 쓰거나 \\\" 로 적는다");
    process.exit(1);
  }
  console.log(`화면 코드 문법 점검 통과(파일 ${n}개)`);
}
