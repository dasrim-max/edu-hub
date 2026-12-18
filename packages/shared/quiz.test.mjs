// 실행: node --test packages/shared/quiz.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CURRICULUM, DEFAULT_PACK, KINDS, LESSON, isRight, kindsOf, lessonsOfSem, lessonsOfUnit, makeQuestion, normPack, packLabel } from "./quiz.js";

// 같은 씨앗이면 같은 수열
const seeded = (s) => () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);

test("모든 유형: 답이 0 이상의 정수, 식을 계산하면 답과 같음, 1000번", () => {
  const r = seeded(7);
  for (const k of KINDS) for (let i = 0; i < 1000; i++) {
    const q = k.gen(r);
    assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < 10000, `${k.id} ${q.t}`);
    assert.equal(eval(q.t.replaceAll("−", "-").replaceAll("×", "*")), q.a, `${k.id} ${q.t}`);
  }
});

test("유형 조건: 받아올림·받아내림 있음/없음", () => {
  const r = seeded(3);
  const nums = (q) => q.t.split(/ [+−×] /).map(Number);
  for (let i = 0; i < 500; i++) {
    const [a, b] = nums(KINDS.find((k) => k.id === "add.1d.carry").gen(r)); assert.ok(a + b >= 11 && a <= 9 && b <= 9);
    const [c, d] = nums(KINDS.find((k) => k.id === "sub.teen.borrow").gen(r)); assert.ok(c >= 11 && c <= 18 && c % 10 < d);
    const [e, f] = nums(KINDS.find((k) => k.id === "add.2d2d").gen(r)); assert.ok(e % 10 + f % 10 <= 9 && e + f <= 99);
    const [g, h] = nums(KINDS.find((k) => k.id === "sub.2d2d.borrow").gen(r)); assert.ok(g % 10 < h % 10 && h >= 10);
    const [m, n] = nums(KINDS.find((k) => k.id === "add.2d2d.carry2").gen(r)); assert.ok(m + n >= 100 && m % 10 + n % 10 >= 10);
  }
});

test("단원·차시 표: id 중복 없음, 유형 id 는 모두 있음", () => {
  const ids = new Set();
  const kindIds = new Set(KINDS.map((k) => k.id));
  for (const g of CURRICULUM) for (const s of g.sems) for (const u of s.units) {
    assert.ok(!ids.has(u.id)); ids.add(u.id);
    for (const l of u.lessons) { assert.ok(!ids.has(l.id)); ids.add(l.id); l.kinds.forEach((k) => assert.ok(kindIds.has(k), k)); }
  }
});

test("옛 섬피스 꾸러미를 같은 범위로 읽음", () => {
  assert.deepEqual(normPack({ ops: ["add", "sub"], levels: [1, 2] }).kinds, ["add.le9", "add.make10", "add.1d.carry", "sub.le9", "sub.from10", "sub.teen.borrow"]);
  assert.deepEqual(normPack({ ops: ["add"], levels: [5] }), { v: 2, kinds: ["add.2d2d.carry"] });
  assert.equal(normPack({ ops: [], levels: [1] }), null);
  assert.equal(normPack({ ops: ["mul"], levels: [9] }), null);
});

test("normPack: 모르는 id·숫자 문제 없는 차시는 빼고, 차시 순으로", () => {
  assert.deepEqual(normPack({ lessons: ["m12-4:sub1", "m11-3:gather", "없음", "m11-3:add1", "m11-3:add1"] }), { v: 2, lessons: ["m11-3:add1", "m12-4:sub1"] });
  assert.equal(normPack({ lessons: ["m11-3:gather"] }), null);
  assert.equal(normPack(null), null);
  assert.equal(normPack("x"), null);
});

test("학기 전체·단원 전체 고르기", () => {
  assert.ok(lessonsOfSem(1, 2).length >= 3);
  assert.ok(!lessonsOfUnit("m11-3").includes("m11-3:gather"));
  assert.deepEqual(lessonsOfSem(9, 9), []);
});

test("수학이랑 확인해요: 단원의 다른 유형을 모두 섞음", () => {
  assert.deepEqual(kindsOf({ lessons: ["m12-2:review"] }), ["add.3n.le9", "sub.3n.le9", "add.make10", "sub.from10", "add.3n.10"]);
  assert.deepEqual(kindsOf({ lessons: ["m21-6:review"] }), ["mul.intro"]);
});

test("packLabel", () => {
  assert.equal(packLabel({ lessons: lessonsOfUnit("m22-2") }), "2-2 2단원 곱셈구구");
  assert.equal(packLabel({ lessons: ["m11-3:add2", "m11-3:zero"] }), "1-1 3단원 덧셈과 뺄셈(6~7, 11차시)");
  assert.equal(packLabel({ ops: ["add"], levels: [2] }), "받아올림 있는 (몇)+(몇)");
  assert.ok(packLabel(null).length > 0);
});

test("makeQuestion: 같은 rnd 면 같은 문제, 꾸러미 범위 안에서만", () => {
  const pack = { lessons: ["m22-2:d36"] };
  assert.deepEqual(makeQuestion(pack, seeded(42)), makeQuestion(pack, seeded(42)));
  const r = seeded(1);
  for (let i = 0; i < 300; i++) assert.ok(["mul.3", "mul.6"].includes(makeQuestion(pack, r).k));
  assert.ok(kindsOf(DEFAULT_PACK).length > 0);
  assert.ok(makeQuestion(undefined, seeded(2)).t);
});

test("isRight", () => {
  const q = { t: "7 + 8", a: 15 };
  assert.ok(isRight(q, "15") && isRight(q, " 15 ") && isRight(q, 15));
  assert.ok(!isRight(q, "16") && !isRight(q, "1 5") && !isRight(q, "") && !isRight(q, "-15") && !isRight(null, "15"));
});

test("서버 사본이 화면 원본과 똑같음", () => {
  for (const f of ["quiz.js", "quiz-kinds.js", "quiz-curriculum.js"]) {
    const a = readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
    const b = readFileSync(new URL(`../../supabase/functions/_shared/${f}`, import.meta.url), "utf8");
    assert.equal(b, a, `supabase/functions/_shared/${f} 를 packages/shared/${f} 로 다시 복사하세요`);
  }
});
