// 실행: node --experimental-strip-types --test supabase/functions/_shared/pseudonym.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { isListedNickname, parseNumber, parseSecret, requiredLevel, satisfies, secretMac, strictest, studentLabel, suggestNicknames } from "./pseudonym.ts";

test("확인 수준: 교사 선택 ?? 기본값, 앱 최소 수준 중 가장 엄격한 것", () => {
  assert.equal(requiredLevel(null, null, []), "picture");                 // 기본값이 없으면 안전한 쪽
  assert.equal(requiredLevel(null, "none", []), "none");
  assert.equal(requiredLevel("none", "picture", []), "none");             // 교사가 낮출 수 있다
  assert.equal(requiredLevel("none", "picture", ["none", "picture"]), "picture");   // 점수·순위 앱이 하나라도 있으면
  assert.equal(requiredLevel("picture", "none", ["none"]), "picture");
  assert.equal(requiredLevel("bad", "none", ["x"]), "none");
  assert.equal(strictest(), "none");
  assert.equal(satisfies("picture", "none"), true);
  assert.equal(satisfies("none", "picture"), false);
  assert.equal(satisfies(null, "picture"), false);                        // 예전(이름 입장) 세션
  assert.equal(satisfies(null, "none"), true);
});

test("번호·비밀 그림 검사", () => {
  assert.equal(parseNumber(7), 7);
  assert.equal(parseNumber("30"), 30);
  for (const bad of [0, 31, 1.5, "7a", "", null, "100"]) assert.equal(parseNumber(bad), null, String(bad));
  assert.deepEqual(parseSecret([0, 11]), [0, 11]);
  for (const bad of [[1, 1], [0, 12], [-1, 2], [1], [1, 2, 3], "0-1", null, [1.5, 2]]) assert.equal(parseSecret(bad), null, JSON.stringify(bad));
});

test("비밀 그림 해시는 학생·순서마다 다르다", async () => {
  const a = await secretMac("k", "s1", [1, 2]);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, await secretMac("k", "s1", [1, 2]));
  assert.notEqual(a, await secretMac("k", "s1", [2, 1]));
  assert.notEqual(a, await secretMac("k", "s2", [1, 2]));
  assert.notEqual(a, await secretMac("k2", "s1", [1, 2]));
});

test("별명 제안: 반에서 안 쓰는 것만, 겹치지 않게", () => {
  const adjs = ["파란", "노란"], nouns = ["고래", "펭귄"];
  let i = 0; const seq = () => [0, 0.3, 0.6, 0.9][i++ % 4];
  const s = suggestNicknames(adjs, nouns, ["파란고래"], 6, seq);
  assert.equal(s.length, 3);                                              // 4가지 중 하나는 이미 씀
  assert.equal(new Set(s).size, 3);
  assert.equal(s.includes("파란고래"), false);
  assert.deepEqual(suggestNicknames([], nouns, []), []);
  assert.equal(isListedNickname(adjs, nouns, "노란펭귄"), true);
  assert.equal(isListedNickname(adjs, nouns, "노란사람"), false);
  assert.equal(isListedNickname(adjs, nouns, "김민준"), false);
  assert.equal(isListedNickname(adjs, nouns, 3), false);
});

test("이름표", () => {
  assert.equal(studentLabel({ number: 7, nickname: "파란고래" }), "7번 · 파란고래");
  assert.equal(studentLabel({ number: 7, nickname: null }), "7번");
  assert.equal(studentLabel({ number: null, nickname: "파란고래" }), "파란고래");   // 별명으로 입장(번호 없음)
  assert.equal(studentLabel({ number: null, nickname: null }), "학생");
});

test("미리보기 주소만 허용(쌤허브 Cloudflare 프로젝트)", async () => {
  const src = await import("node:fs").then((fs) => fs.readFileSync(new URL("./common.ts", import.meta.url), "utf8"));
  const re = new RegExp(/isPreviewOrigin = \(o: string\) => (\/.*\/)\.test/.exec(src)![1].slice(1, -1));
  assert.equal(re.test("https://claude-confident-cannon-wv7v.edu-hub-e3o.pages.dev"), true);
  assert.equal(re.test("https://ef74a07c.edu-hub-e3o.pages.dev"), true);
  for (const bad of ["https://edu-hub-e3o.pages.dev.evil.com", "http://a.edu-hub-e3o.pages.dev", "https://a.b.edu-hub-e3o.pages.dev", "https://evil.pages.dev", "https://xedu-hub-e3o.pages.dev"]) assert.equal(re.test(bad), false, bad);
});
