// 게임 앱 공통(모둠 이름·다시 읽기·두 기기 연결 코드) 시험: node --test packages/shared/teams.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { teamName, fillNames, cleanName, groupName, AUTO_NAMES, NAME_MAX } from "./teams.js";
import { startPolling } from "./poll.js";
import { newCode, isCode, normCode, CODE_LEN, CODE_ABC } from "./relay.js";

test("모둠 이름 다듬기·보이기", () => {
  assert.equal(cleanName("  햇살   모둠 "), "햇살");
  assert.equal(cleanName("아주아주긴이름입니다"), "아주아주긴이".slice(0, NAME_MAX));
  assert.equal(teamName(["햇살"], 0), "햇살 모둠");
  assert.equal(teamName(["3"], 0), "3모둠");
  assert.equal(teamName([], 1), "2모둠");
  assert.equal(groupName(0), "1모둠");
});

test("fillNames: 빈 칸·겹침은 자동 이름, 겹치지 않음, pool 바꾸기", () => {
  let s = 7; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const out = fillNames(["별빛", "", "별빛", "고래 모둠"], 5, rnd);
  assert.equal(out.length, 5);
  assert.equal(out[0], "별빛"); assert.equal(out[3], "고래");
  assert.equal(new Set(out).size, 5);
  assert.ok(out.every((x) => x && x.length <= NAME_MAX));
  assert.ok(out.filter((x, i) => i === 1 || i === 2 || i === 4).every((x) => AUTO_NAMES.includes(x)));
  assert.deepEqual(fillNames([], 2, rnd, ["토성", "화성"]).sort(), ["토성", "화성"]);
  assert.deepEqual(fillNames([], 3, rnd, ["토성"]).filter((x) => /^\d$/.test(x)).length, 2);   // 모자라면 번호
});

test("startPolling: 바로 한 번 읽고, 겹쳐 부르지 않고, stop 하면 멈춤", async () => {
  let n = 0, release;
  const p = startPolling(() => { n++; return new Promise((ok) => { release = ok; }); }, 1000);
  assert.equal(n, 1);
  await p.now(); assert.equal(n, 1);          // 앞 읽기가 안 끝났으면 건너뜀
  release(); await new Promise((r) => setTimeout(r, 0));
  const q = p.now(); release(); await q; assert.equal(n, 2);
  p.stop(); await p.now(); assert.equal(n, 2);
  let err = null;
  const p2 = startPolling(() => { throw new Error("x"); }, 1000, { onError: (e) => { err = e; } });
  await new Promise((r) => setTimeout(r, 0)); p2.stop();
  assert.equal(err?.message, "x");
});

test("연결 코드: 8글자, 헷갈리는 글자 없음, 사람이 넣은 코드 다듬기", () => {
  for (let i = 0; i < 200; i++) { const c = newCode(); assert.ok(isCode(c) && c.length === CODE_LEN && !/[01OI]/.test(c), c); }
  assert.ok(!/[01OI]/.test(CODE_ABC));
  assert.equal(normCode("k7m2 qx4p"), "K7M2QX4P");
  assert.equal(normCode("K7M2-QX4P"), "K7M2QX4P");
  assert.equal(normCode("K7M2QX4"), "");
  assert.equal(normCode("K7M2QX40"), "");   // 0 은 쓰지 않음
  assert.equal(isCode(null), false);
});
