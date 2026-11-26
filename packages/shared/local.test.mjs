// 실행: node --test packages/shared/local.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { makeStore } from "./local.js";

const fake = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), _m: m }; };

test("값 쓰고 읽고 지우기, 앱마다 키가 나뉨", () => {
  const st = fake();
  const a = makeStore(() => st, "moaboard"), b = makeStore(() => st, "weather");
  assert.equal(a.set("view", { x: 1 }), true);
  assert.deepEqual(a.get("view"), { x: 1 });
  assert.equal(b.get("view", "없음"), "없음");
  assert.ok([...st._m.keys()].every((k) => k.startsWith("hub:local:")));
  a.remove("view");
  assert.equal(a.get("view", 7), 7);
});

test("깨진 값은 fallback, 저장이 막혀도 오류 없이 메모리로 계속", () => {
  const st = fake();
  const a = makeStore(() => st, "x");
  st._m.set("hub:local:x:bad", "{깨짐");
  assert.equal(a.get("bad", "기본"), "기본");
  const blocked = makeStore(() => { throw new Error("denied"); }, "x");
  assert.equal(blocked.set("k", 5), false);
  assert.equal(blocked.get("k"), 5);        // 이 화면이 열려 있는 동안은 유지
  blocked.remove("k");
  assert.equal(blocked.get("k", 0), 0);
  const full = makeStore(() => ({ getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem() {} }), "x");
  assert.equal(full.set("k", 1), false);
});

test("쓰던 글(draft) 저장·불러오기·지우기", () => {
  const a = makeStore(() => fake(), "x");
  const d = a.draft("card-1");
  assert.equal(d.load(), null);
  d.save({ text: "안녕" });
  assert.deepEqual(d.load(), { text: "안녕" });
  assert.equal(typeof d.savedAt(), "number");
  d.clear();
  assert.equal(d.load(), null);
});
