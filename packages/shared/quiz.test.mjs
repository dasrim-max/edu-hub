// 실행: node --test packages/shared/quiz.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { josa, ro } from "./quiz-kinds-56.js";
import { CURRICULUM, DEFAULT_PACK, KINDS, LESSON, isRight, questionText, plainText, readFraction, kindsOf, lessonsOfSem, lessonsOfUnit, makeQuestion, normPack, packLabel } from "./quiz.js";

// 같은 씨앗이면 같은 수열
const seeded = (s) => () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);

test("모든 유형: 답이 0 이상의 정수, 식을 계산하면 답과 같음, 1000번", () => {
  const r = seeded(7);
  for (const k of KINDS) for (let i = 0; i < 1000; i++) {
    const q = k.gen(r);
    if (q.f) continue;   // 분수·소수·두 칸 답은 아래 시험
    assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < 1e9, `${k.id} ${q.t}`);
    if (/^[\d +−×÷()]+$/.test(q.t)) assert.equal(eval(q.t.replaceAll("−", "-").replaceAll("×", "*").replaceAll("÷", "/")), q.a, `${k.id} ${q.t}`);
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
  assert.deepEqual(normPack({ lessons: ["m12-4:sub1", "cj51-6:cm2", "없음", "m11-3:add1", "m11-3:add1"] }), { v: 2, lessons: ["m11-3:add1", "m12-4:sub1"] });
  assert.equal(normPack({ lessons: ["cj51-6:cm2"] }), null);   // 숫자 문제가 없는 차시(1cm² 알아보기)
  assert.equal(normPack(null), null);
  assert.equal(normPack("x"), null);
});

test("학기 전체·단원 전체 고르기", () => {
  assert.ok(lessonsOfSem(1, 2).length >= 3);
  assert.ok(!lessonsOfUnit("cj51-6").includes("cj51-6:cm2"));
  assert.deepEqual(lessonsOfSem(9, 9), []);
});

test("수학이랑 확인해요: 단원의 다른 유형을 모두 섞음", () => {
  assert.deepEqual(kindsOf({ lessons: ["m12-2:review"] }), ["add.3n.le9", "sub.3n.le9", "add.make10", "sub.from10", "add.3n.10"]);
  assert.deepEqual(kindsOf({ lessons: ["m21-6:review"] }), ["box.count", "box.times", "mul.intro"]);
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
  for (const f of ["quiz.js", "quiz-kinds.js", "quiz-kinds-34.js", "quiz-kinds-56.js", "quiz-kinds-fd.js", "quiz-curriculum.js", "quiz-curriculum-2.js", "quiz-kinds-mc.js", "quiz-curriculum-mc.js", "quiz-kinds-geo.js", "quiz-kinds-box.js", "quiz-kinds-word.js", "quiz-kinds-shape.js", "teams.js", "quiz-text.js", "app-settings.js"]) {
    const a = readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
    const b = readFileSync(new URL(`../../supabase/functions/_shared/${f}`, import.meta.url), "utf8");
    assert.equal(b, a, `supabase/functions/_shared/${f} 를 packages/shared/${f} 로 다시 복사하세요`);
  }
});

// ── 5~6학년(성취기준)
const K = (id) => KINDS.find((k) => k.id === id);
const nums = (t) => (t.match(/\d+/g) || []).map(Number);
const gcdT = (a, b) => (b ? gcdT(b, a % b) : a);

test("5~6: 문장·빈칸 문제의 답을 다시 계산해 확인, 1000번씩", () => {
  const r = seeded(11);
  for (let i = 0; i < 1000; i++) {
    let q = K("gcd").gen(r), [a, b] = nums(q.t); assert.equal(q.a, gcdT(a, b), q.t); assert.ok(a <= 96 && b <= 96 && a !== b);
    q = K("lcm").gen(r); [a, b] = nums(q.t); assert.equal(q.a, (a * b) / gcdT(a, b), q.t);
    q = K("ratio.box").gen(r); const v = q.t.replace("□", String(q.a)).split(/ [:=] /).map(Number); assert.equal(v[0] * v[3], v[1] * v[2], q.t);
    q = K("ratio.share").gen(r); const [tot, x, y] = nums(q.t); assert.equal(q.a, q.t.includes("앞") ? (tot * x) / (x + y) : (tot * y) / (x + y), q.t);
    q = K("mean").gen(r); const xs = nums(q.t); assert.equal(q.a * xs.length, xs.reduce((s2, n) => s2 + n, 0), q.t);
    q = K("range.count").gen(r); const [lo, hi] = nums(q.t); let c = 0;
    for (let n = 1; n <= 200; n++) if ((q.t.includes("이상") ? n >= lo : n > lo) && (q.t.includes("이하") ? n <= hi : n < hi)) c++;
    assert.equal(q.a, c, q.t);
    q = K("round").gen(r); assert.equal(q.a % (q.t.includes("천의") ? 1000 : q.t.includes("백의") ? 100 : 10), 0, q.t);
    q = K("area.poly").gen(r); assert.ok(Number.isInteger(q.a) && q.a > 0, q.t);
    q = K("div.count").gen(r); const [n0] = nums(q.t); assert.equal(q.a, Array.from({ length: n0 }, (_, j) => j + 1).filter((d) => n0 % d === 0).length);
  }
});

test("questionText: 식은 = ?, 문장·빈칸은 그대로", () => {
  assert.equal(questionText({ t: "7 + 8" }), "7 + 8 = ?");
  assert.equal(questionText({ t: "3 : 4 = □ : 20" }), "3 : 4 = □ : 20");
  assert.equal(questionText({ t: "12와 18의 최대공약수는 얼마인가요?" }), "12와 18의 최대공약수는 얼마인가요?");
  const q = makeQuestion({ lessons: ["6수01-04"] }, seeded(5)); assert.equal(q.s, questionText(q));
});

test("5~6 성취기준: 45개 모두 있고, 숫자 문제가 있는 것만 고를 수 있음", () => {
  const g = CURRICULUM.find((x) => x.grade === 56);
  const all = g.sems.flatMap((s2) => s2.units.flatMap((u) => u.lessons));
  assert.equal(all.length, 45);
  assert.ok(all.every((l) => /^6수0[1-4]-\d\d$/.test(l.id)));
  assert.deepEqual(lessonsOfSem(56, 2), ["6수02-01", "6수02-02", "6수02-03", "6수02-04", "6수02-05"]);   // 대응 관계·비 연결(2026-12-19)
  assert.equal(packLabel({ lessons: ["6수01-04", "6수01-05"] }), "5~6 성취기준 약수와 배수");
  assert.equal(packLabel({ lessons: ["6수03-11", "6수03-13"] }), "5~6 성취기준 다각형의 둘레와 넓이(6수03-11, 6수03-13)");
});

test("isRight: 큰 수·쉼표", () => {
  assert.ok(isRight({ a: 30000 }, "30,000") && isRight({ a: 5000000 }, "5000000"));
});

test("숫자 뒤 조사", () => {
  assert.deepEqual([12, 10, 3, 6, 100, 1000, 20000, 15].map((n) => josa(n, "과", "와")), ["12와", "10과", "3과", "6과", "100과", "1000과", "20000과", "15와"]);
  assert.deepEqual([3847, 3842].map((n) => josa(n, "을", "를")), ["3847을", "3842를"]);
  assert.deepEqual([4, 7, 3, 6, 10, 2].map(ro), ["4로", "7로", "3으로", "6으로", "10으로", "2로"]);
});

test("5·6학년 천재교과서: 차시별 유형, 확인해요는 단원 섞어서, 요약", () => {
  assert.deepEqual(kindsOf({ lessons: ["cj51-6:tri"] }), ["area.tri", "g.tri.area"]);   // 그림 문제도 함께
  assert.deepEqual(kindsOf({ lessons: ["cj51-1:review"] }), ["mix.as", "mix.md", "mix.asm", "mix.asd", "mix.all", "w.mix"]);   // 확인 차시에는 이야기 문제도
  assert.equal(packLabel({ lessons: ["cj51-1:as", "cj51-1:md"] }), "5-1(천재) 1단원 자연수의 혼합 계산(2, 3차시)");
  assert.equal(packLabel({ lessons: lessonsOfUnit("cj62-4") }), "6-2(천재) 4단원 비례식과 비례배분");
  assert.deepEqual(kindsOf({ lessons: ["cj51-2:mul"] }), ["mc.mult"]);   // 배수 차시는 객관식으로
  const r = seeded(9);
  for (let i = 0; i < 300; i++) {
    assert.match(makeQuestion({ lessons: ["cj52-1:ie"] }, r).s, / 이상 \d+ 이하인/);
    assert.match(makeQuestion({ lessons: ["cj52-1:ud"] }, r).s, /(올림|버림)하여/);
    assert.match(makeQuestion({ lessons: ["cj51-6:trap"] }, r).s, /사다리꼴/);
  }
});

test("5·6학년 아이스크림미디어: 출판사별 표·요약·세부 유형", () => {
  assert.deepEqual(lessonsOfSem("5ic", 2).filter((id) => /^ic52-[16]:/.test(id)), ["ic52-1:ie", "ic52-1:ou", "ic52-1:range", "ic52-1:up", "ic52-1:down", "ic52-1:h", "ic52-1:round", "ic52-1:review", "ic52-6:mean1", "ic52-6:mean2", "ic52-6:mean3", "ic52-6:chance", "ic52-6:review"]);
  assert.deepEqual([...new Set(lessonsOfSem("5ic", 2).map((id) => id.split(":")[0]))], ["ic52-1", "ic52-2", "ic52-3", "ic52-4", "ic52-5", "ic52-6"]);   // 단원 번호 순서
  assert.ok(lessonsOfSem("5cj", 1).every((id) => id.startsWith("cj")));
  assert.equal(packLabel({ lessons: ["ic51-6:tri1", "ic51-6:tri2"] }), "5-1(아이스크림) 6단원 다각형의 둘레와 넓이(10, 11차시)");
  assert.deepEqual(kindsOf({ lessons: ["ic52-6:review"] }), ["mean", "mc.chance", "mc.chance.num"]);
  const r = seeded(4);
  for (let i = 0; i < 300; i++) {
    assert.match(makeQuestion({ lessons: ["ic52-1:up"] }, r).s, /올림하여/);
    assert.match(makeQuestion({ lessons: ["ic52-1:down"] }, r).s, /버림하여/);
    assert.match(makeQuestion({ lessons: ["ic51-6:reg"] }, r).s, /한 변이 \d+cm인 정|정.각형의 둘레/);
    assert.match(makeQuestion({ lessons: ["ic51-6:quad"] }, r).s, /직사각형|정사각형|평행사변형|마름모/);
  }
  const q = K("round.up").gen(seeded(8)), [n, place] = [Number(q.t.match(/^\d+/)[0]), q.t.includes("천의") ? 1000 : q.t.includes("백의") ? 100 : 10];
  assert.equal(q.a, Math.ceil(n / place) * place, q.t);
});

test("5·6학년 지학사", () => {
  assert.equal(packLabel({ lessons: ["jh51-6:tri"] }), "5-1(지학사) 6단원 다각형의 둘레와 넓이(9~10차시)");
  assert.deepEqual(kindsOf({ lessons: ["jh52-1:use"] }), ["range.count", "round", "mc.range"]);
  assert.deepEqual([...new Set(lessonsOfSem("6jh", 2).map((id) => id.split(":")[0]))], ["jh62-1", "jh62-2", "jh62-3", "jh62-4", "jh62-5", "jh62-6"]);
  assert.ok(!lessonsOfUnit("jh61-6").includes("jh61-6:cm3"));
});

// ── 3~4학년
test("3~4: 받아올림·받아내림 횟수, 나눗셈 몫·나머지, 등호 □, 각도", () => {
  const r = seeded(21);
  const carries = (a, b) => { let c = 0, n = 0; for (let i = 0; i < 3; i++) { const s2 = Math.floor(a / 10 ** i) % 10 + Math.floor(b / 10 ** i) % 10 + c; c = s2 >= 10 ? 1 : 0; n += c; } return n; };
  for (let i = 0; i < 1000; i++) {
    let q = K("add3.c0").gen(r), [a, b] = nums(q.t); assert.equal(carries(a, b), 0, q.t);
    q = K("add3.c1").gen(r); [a, b] = nums(q.t); assert.equal(carries(a, b), 1, q.t);
    q = K("add3.c2").gen(r); [a, b] = nums(q.t); assert.ok(carries(a, b) >= 2, q.t);
    for (const id of ["div.21r", "div.31r", "div.t", "div.22", "div.31"]) {
      q = K(id).gen(r); [a, b] = nums(q.t);
      if (q.t.includes("나머지")) { assert.equal(q.a, a % b, q.t); assert.ok(q.a > 0); }
      else if (q.t.includes("몫")) { assert.equal(q.a, Math.floor(a / b), q.t); assert.ok(a % b > 0); }
      else assert.equal(q.a * b, a, q.t);
    }
    q = K("eq.box").gen(r);
    const ex = q.t.replace("□", String(q.a)).replaceAll("−", "-").replaceAll("×", "*").split(" = ");
    assert.equal(eval(ex[0]), eval(ex[1]), q.t); assert.ok(q.a > 0 && q.a < 100, q.t);
    q = K("ang.tri").gen(r); assert.ok(q.a > 0 && q.a < 180, q.t);
    q = K("div.21").gen(r); [a, b] = nums(q.t); assert.ok(a >= 10 && a <= 99 && a % b === 0, q.t);
    q = K("div.t1.n").gen(r); [a, b] = nums(q.t); assert.ok(a % 10 === 0 && (a / 10) % b === 0, q.t);
    q = K("div.t1.c").gen(r); [a, b] = nums(q.t); assert.ok(a % b === 0 && (a / 10) % b !== 0 && a / b >= 10, q.t);
    q = K("div.21.n").gen(r); [a, b] = nums(q.t); assert.ok(Math.floor(a / 10) % b === 0 && (a % 10) % b === 0, q.t);
    q = K("div.21.c").gen(r); [a, b] = nums(q.t); assert.ok(a % b === 0 && Math.floor(a / 10) % b !== 0 && a / b >= 10, q.t);
    q = K("div.2by2").gen(r); [a, b] = nums(q.t); assert.ok(a <= 99 && b >= 11, q.t);
    q = K("div.3by2").gen(r); [a, b] = nums(q.t); assert.ok(a >= 100 && a <= 999 && b >= 11, q.t);
  }
});

test("3·4학년 지학사·3~4 성취기준", () => {
  assert.equal(packLabel({ lessons: ["jh32-3:21r"] }), "3-2(지학사) 3단원 나눗셈(5차시)");
  assert.ok(lessonsOfSem("3jh", 1).includes("jh31-5:sec") && lessonsOfSem("3jh", 1).includes("jh31-5:add"));
  assert.deepEqual(kindsOf({ lessons: ["jh31-5:add"] }), ["two.time.add", "two.time.sub"]);
  const g = CURRICULUM.find((x) => x.grade === 34), all = g.sems.flatMap((s2) => s2.units.flatMap((u) => u.lessons));
  assert.equal(all.length, 47);
  assert.ok(all.every((l) => /^4수0[1-4]-\d\d$/.test(l.id)));
  assert.equal(packLabel({ lessons: ["4수01-07"] }), "3~4 성취기준 세 자리 수 범위의 나눗셈(4수01-07)");
});

test("normPack oneGrade: 두 표(다른 학년, 같은 학년의 다른 출판사·성취기준)에 걸치면 null", () => {
  const one = { oneGrade: true };
  assert.ok(normPack({ lessons: ["m11-3:add1", "m12-4:add1"] }, one));          // 1학년 1·2학기는 한 표
  assert.equal(normPack({ lessons: ["m11-3:add1", "m21-3:add1"] }, one), null);  // 1학년 + 2학년
  assert.equal(normPack({ lessons: ["cj51-1:as", "ic51-1:as"] }, one), null);    // 5학년 천재 + 아이스크림
  assert.equal(normPack({ lessons: ["jh51-1:as", "6수01-04"] }, one), null);     // 5학년 지학사 + 성취기준
  assert.ok(normPack({ lessons: ["m11-3:add1", "m21-3:add1"] }));                 // 옵션 없으면 그대로
  assert.ok(normPack({ ops: ["add"], levels: [1, 5] }, one));                     // 옛 꾸러미(유형)는 검사하지 않음
});

test("3·4학년 천재교과서", () => {
  assert.equal(packLabel({ lessons: ["cj32-2:t1c"] }), "3-2(천재) 2단원 나눗셈(4차시)");
  assert.deepEqual(kindsOf({ lessons: ["cj41-4:use"] }), ["mul.3x2", "div.3by2", "w.mul32", "w.div2"]);   // 활용 차시에는 이야기 문제도
  assert.equal(normPack({ lessons: ["cj31-2:a0", "jh31-1:a0"] }, { oneGrade: true }), null);
});

test("4학년 천재교과서(한대희 외)", () => {
  assert.equal(packLabel({ lessons: ["cj241-3:dt"] }), "4-1(천재 한대희) 3단원 곱셈과 나눗셈(5차시)");
  assert.equal(normPack({ lessons: ["cj241-3:dt", "cj41-4:dt"] }, { oneGrade: true }), null);   // 같은 천재라도 다른 교과서는 다른 표
});

test("3·4학년 아이스크림: 곱셈 올림 위치, 나머지 나눗셈 내림, 몫 자릿수", () => {
  const r = seeded(31);
  const carry = (a, b) => { const out = []; let c = 0; for (const d of String(a).split("").reverse().map(Number)) { const p = d * b + c; out.push(p >= 10); c = Math.floor(p / 10); } return out; };
  for (let i = 0; i < 1000; i++) {
    let q = K("mul.21.ct").gen(r), [a, b] = nums(q.t), c = carry(a, b); assert.ok(!c[0] && c[1] && a % 10, q.t);
    q = K("mul.21.co").gen(r); [a, b] = nums(q.t); c = carry(a, b); assert.ok(c[0] && !c[1], q.t);
    q = K("mul.31.c1").gen(r); [a, b] = nums(q.t); assert.equal(carry(a, b).filter(Boolean).length, 1, q.t);
    q = K("div.21r.c").gen(r); [a, b] = nums(q.t); assert.ok(a % b && Math.floor(a / 10) % b && a / b >= 10, q.t);
    q = K("div.21r.n").gen(r); [a, b] = nums(q.t); assert.ok(a % b && Math.floor(a / 10) % b === 0, q.t);
    q = K("div.22.q1").gen(r); [a, b] = nums(q.t); assert.ok(Math.floor(a / b) < 10 && b % 10, q.t);
    q = K("div.22.q2r").gen(r); [a, b] = nums(q.t); assert.ok(Math.floor(a / b) >= 10 && a % b, q.t);
  }
  assert.equal(packLabel({ lessons: ["ic31-4:ct"] }), "3-1(아이스크림) 4단원 곱셈(4차시)");
});

// ── 분수·소수·두 칸 답
/** 식 글자를 분수로 계산: "[1 2/3] + [3/4]" → [분자, 분모] (+ − × ÷ 왼쪽부터 같은 우선순위 — 두 수 식만 씀) */
function evalFrac(t) {
  const g = (a, b) => (b ? g(b, a % b) : a), R = ([n, d]) => { const k = g(Math.abs(n), d); return [n / k, d / k]; };
  const tok = t.match(/\[[^\]]+\]|\d+|[+−×÷]/g).map((x) => {
    if (/^[+−×÷]$/.test(x)) return x;
    const m = x.match(/^\[(?:(\d+) )?(\d+)\/(\d+)\]$/); return m ? [Number(m[1] || 0) * Number(m[3]) + Number(m[2]), Number(m[3])] : [Number(x), 1];
  });
  let [v, ...rest] = tok;
  for (let i = 0; i < rest.length; i += 2) {
    const [a, b] = v, [c, d] = rest[i + 1], op = rest[i];
    v = R(op === "+" ? [a * d + c * b, b * d] : op === "−" ? [a * d - c * b, b * d] : op === "×" ? [a * c, b * d] : [a * d, b * c]);
  }
  return v;
}
test("분수 유형: 식을 계산하면 답과 같음, 답은 양수, 1000번", () => {
  const r = seeded(41);
  for (const k of KINDS.filter((x) => /^fr\.(add|sub|mul|div)/.test(x.id))) for (let i = 0; i < 1000; i++) {
    const q = k.gen(r); assert.equal(q.f, "frac");
    assert.deepEqual(q.a, evalFrac(q.t), `${k.id} ${q.t}`); assert.ok(q.a[0] > 0, q.t);
  }
});
test("소수 유형: 식을 계산하면 답과 같음(정수로 계산), 1000번", () => {
  const r = seeded(43), toInt = (x, p) => { const [i, f = ""] = x.split("."); return BigInt(i + f.padEnd(p, "0")); };
  for (const k of KINDS.filter((x) => /^dec\.(add|sub|mul\.(dn|nd|dd)|div\.(dn|dd|nd))/.test(x.id))) for (let i = 0; i < 1000; i++) {
    const q = k.gen(r), [a, op, b] = q.t.split(" "), P = 6, A = toInt(a, P), B = toInt(b, P), X = toInt(q.a, P), S = 10n ** BigInt(P);
    const want = op === "+" ? A + B : op === "−" ? A - B : op === "×" ? (A * B) / S : (A * S) / B;
    assert.equal(X, want, `${k.id} ${q.t} → ${q.a}`);
    assert.ok(!/\.\d*0$/.test(q.a), q.a);
  }
});
test("두 칸 답: 단위를 바꿔 계산하면 같음", () => {
  const r = seeded(47);
  for (const id of ["two.time.add", "two.time.sub", "two.vol", "two.wt"]) for (let i = 0; i < 500; i++) {
    const q = K(id).gen(r), per = q.u[1] === "분" || q.u[1] === "초" ? 60 : 1000, n = nums(q.t);
    const x = n[0] * per + n[1], y = n[2] * per + n[3], z = q.t.includes(" + ") ? x + y : x - y;
    assert.deepEqual(q.a, [Math.floor(z / per), z % per], q.t); assert.ok(z > 0 && n[1] < per && n[3] < per);
  }
});
test("isRight: 분수(크기가 같으면 맞음, 기약·대분수 조건), 소수, 두 칸", () => {
  const q = { f: "frac", a: [29, 12] };
  for (const ok of [{ w: "2", n: "5", d: "12" }, { w: "2", n: "10", d: "24" }, { w: "", n: "29", d: "12" }, "2 5/12", "29/12", "58/24"]) assert.ok(isRight(q, ok), JSON.stringify(ok));
  for (const no of [{ w: "2", n: "5", d: "" }, { w: "2", n: "5", d: "0" }, "2 5/13", "", null, "2.4", { w: "a", n: "1", d: "2" }]) assert.ok(!isRight(q, no), JSON.stringify(no));
  const low = { f: "frac", a: [3, 4], lowest: true };
  assert.ok(isRight(low, "3/4") && !isRight(low, "6/8"));
  const mx = { f: "frac", a: [29, 12], mixed: true };
  assert.ok(isRight(mx, "2 5/12") && !isRight(mx, "29/12"));
  const whole = { f: "frac", a: [6, 1] };
  assert.ok(isRight(whole, { w: "6", n: "", d: "" }) && isRight(whole, "6") && isRight(whole, "12/2"));
  const d = { f: "dec", a: "2.4" };
  assert.ok(isRight(d, "2.4") && isRight(d, "2.40") && isRight(d, 2.4) && !isRight(d, "2.04") && !isRight(d, "24") && !isRight(d, ".4"));
  assert.ok(isRight({ f: "dec", a: "20" }, "20") && isRight({ f: "dec", a: "20" }, "20.0"));
  const t = { f: "two", a: [4, 15], u: ["시간", "분"] };
  assert.ok(isRight(t, ["4", "15"]) && isRight(t, "4,15") && isRight(t, "4 15") && !isRight(t, ["4", "16"]) && !isRight(t, ["4"]));
  assert.ok(isRight({ a: 15 }, "15"));   // 정수(옛 문제) 그대로
  assert.deepEqual(readFraction("3 1/2"), { w: 3, n: 1, d: 2 });
  assert.equal(plainText("[1 2/3] + [3/4] = ?"), "1 2/3 + 3/4 = ?");
});

// ── 분수·소수·두 칸 차시 연결, 천재(한대희) 3·5·6학년 (quiz-curriculum-2.js)
test("분수·소수 차시: 모든 출판사 표에 연결, 한대희 표, 차시 id 겹침 없음", () => {
  const ids = CURRICULUM.flatMap((g) => g.sems.flatMap((s2) => s2.units.flatMap((u) => u.lessons.map((l) => l.id))));
  assert.equal(new Set(ids).size, ids.length, "차시 id 가 겹침");
  const units = CURRICULUM.flatMap((g) => g.sems.flatMap((s2) => s2.units.map((u) => u.id)));
  assert.equal(new Set(units).size, units.length, "단원 id 가 겹침");
  for (const g of CURRICULUM) for (const s2 of g.sems) for (const u of s2.units) for (const l of u.lessons) for (const k of l.kinds) assert.ok(KINDS.some((x) => x.id === k), `${l.id}: 없는 유형 ${k}`);
  // 출판사 표마다 4-2·5·6학년 분수/소수 단원이 있다
  for (const key of ["4jh", "4cj", "4cj2", "4ic"]) assert.ok(lessonsOfSem(key, 2).length > 0, key);
  for (const key of ["5cj", "5cj2", "5ic", "5jh", "6cj", "6cj2", "6ic", "6jh"]) for (const sem of [1, 2]) {
    const f = lessonsOfSem(key, sem).filter((id) => kindsOf({ lessons: [id] }).some((k) => KINDS.find((x) => x.id === k).gen(seeded(1)).f));
    assert.ok(f.length > 0, `${key}-${sem} 분수·소수 차시 없음`);
  }
  // 학년 안 출판사 순서: 천재(박만구) 바로 뒤에 천재(한대희)
  const pubs = (gr) => CURRICULUM.filter((g) => g.grade === gr).map((g) => g.pub);
  for (const gr of [3, 4, 5, 6]) { const p = pubs(gr); assert.equal(p.indexOf("cj2"), p.indexOf("cj") + 1, `${gr}학년 ${p}`); }
  assert.equal(packLabel({ lessons: ["cj52-4:dd1", "cj52-4:dd2"] }), "5-2(천재) 4단원 소수의 곱셈(4, 5차시)");
  assert.equal(packLabel({ lessons: ["cj252-2:ff", "cj252-2:ff2"] }), "5-2(천재 한대희) 2단원 분수의 곱셈(6, 7차시)");
  assert.deepEqual(kindsOf({ lessons: ["cj252-2:mm"] }), ["fr.mul.mixed"]);
  for (let i = 0, r3 = seeded(63); i < 200; i++) {
    let q = K("fr.divnn.lt1").gen(r3); assert.ok(q.a[0] < q.a[1], q.t);
    q = K("fr.divnn.gt1").gen(r3); assert.ok(q.a[0] > q.a[1] && q.a[1] > 1, q.t);
    const two = (t) => t.match(/\[(\d+)\/(\d+)\] ÷ \[(\d+)\/(\d+)\]/).slice(1).map(Number);
    let [a, b, c, d] = two((q = K("fr.div.same.e").gen(r3)).t); assert.ok(b === d && a % c === 0 && q.a[1] === 1 && q.a[0] === a / c, q.t);
    [a, b, c, d] = two((q = K("fr.div.same.r").gen(r3)).t); assert.ok(b === d && a % c !== 0 && q.a[0] * c === q.a[1] * a, q.t);
    [a, b, c, d] = two((q = K("fr.div.diff").gen(r3)).t); assert.ok(b !== d && q.a[0] * b * c === q.a[1] * a * d, q.t);
  }
  assert.deepEqual(kindsOf({ lessons: ["ic42-1:review"] }), ["fr.add.same", "fr.add.msame", "fr.sub.same", "fr.sub.msame", "fr.sub.whole", "w.fr.same"]);
  assert.deepEqual(kindsOf({ lessons: ["cj232-5:review"] }), ["u.wt", "two.wt", "u.vol", "two.vol"]);
  const r = seeded(31);
  for (let i = 0; i < 200; i++) {
    const q = makeQuestion({ lessons: ["jh62-5:use"] }, r); assert.match(q.s, /원/); assert.equal(q.f, "dec");
    assert.equal(makeQuestion({ lessons: ["ic62-1:mixed"] }, r).f, "frac");
    assert.equal(makeQuestion({ lessons: ["cj231-5:add"] }, r).f, "two");
  }
});

test("새 분수 유형: (대분수)×(자연수), (자연수)×(대분수), (대분수)÷(자연수)", () => {
  const r = seeded(32), val = (t) => { const m = t.match(/\[(\d+) (\d+)\/(\d+)\]/); return Number(m[1]) + Number(m[2]) / Number(m[3]); };
  for (let i = 0; i < 300; i++) {
    for (const [id, f] of [["fr.mul.mn", (m, k) => m * k], ["fr.mul.nm", (m, k) => m * k], ["fr.div.mn", (m, k) => m / k]]) {
      const q = K(id).gen(r), m = val(q.t), k = Number(q.t.replace(/\[[^\]]*\]/, "").match(/\d+/)[0]);
      assert.equal(q.f, "frac", q.t);
      assert.ok(Math.abs(q.a[0] / q.a[1] - f(m, k)) < 1e-9, q.t);
      assert.ok(isRight(q, `${q.a[0]}/${q.a[1]}`), q.t);
      const [, n, d] = q.t.match(/\[\d+ (\d+)\/(\d+)\]/).map(Number); assert.ok(n < d && (function g(a, b) { return b ? g(b, a % b) : a; })(n, d) === 1, q.t);
    }
  }
});

test("문장 문제(…나타내세요, …인가요? (원주율 3.14))에는 \" = ?\" 를 붙이지 않는다", () => {
  const r = seeded(41);
  for (const k of KINDS) for (let i = 0; i < 30; i++) {
    const q = makeQuestion({ v: 2, kinds: [k.id] }, r);
    if (/[가-힣]{2,}(요|요\?|\))/.test(q.s) && !/□/.test(q.s)) assert.ok(!q.s.endsWith(" = ?"), `${k.id}: ${q.s}`);
  }
  assert.equal(questionText({ t: "10 ÷ 8의 몫을 분수로 나타내세요" }), "10 ÷ 8의 몫을 분수로 나타내세요");
  assert.equal(questionText({ t: "지름이 8cm인 원의 원주는 몇 cm인가요? (원주율 3.14)" }), "지름이 8cm인 원의 원주는 몇 cm인가요? (원주율 3.14)");
  assert.equal(questionText({ t: "7 + 8" }), "7 + 8 = ?");
});

// ── 객관식(quiz-kinds-mc.js, quiz-curriculum-mc.js)
test("객관식: 보기 2~5개, 겹침 없음, 정답은 하나, 정답 글자로 채점", () => {
  const r = seeded(51), mc = KINDS.filter((k) => k.id.startsWith("mc."));
  assert.ok(mc.length >= 20);
  const fv = (x) => { const m = x.match(/^\[(?:(\d+) )?(\d+)\/(\d+)\]$/); return m ? (Number(m[1] || 0) * Number(m[3]) + Number(m[2])) / Number(m[3]) : null; };
  for (const k of mc) for (let i = 0; i < 300; i++) {
    const q = k.gen(r), tag = `${k.id}: ${q.t} | ${q.c}`;
    assert.equal(q.f, "choice", tag);
    assert.ok(q.c.length >= 2 && q.c.length <= 5 && new Set(q.c).size === q.c.length && q.c.includes(q.a), tag);
    assert.ok(isRight(q, q.a) && !isRight(q, q.c.find((x) => x !== q.a)), tag);
    assert.ok(!isRight(q, 0) && !isRight(q, null), tag);
    const nums = (s2) => s2.split(" ○ ").map((x) => x.replace(/에서.*$/, "").replace(/,/g, ""));
    if (q.t.includes(" ○ ")) {   // 크기 비교: 기호가 정말 맞는지
      const [x, y] = nums(q.t).map((v) => fv(v) ?? Number(v));
      assert.equal(q.a, x > y ? ">" : x < y ? "<" : "=", tag);
    }
    if (k.id === "mc.fr.equiv") assert.equal(q.c.filter((x) => fv(x) === fv(q.t.match(/^\[[^\]]+\]/)[0])).length, 1, tag);
    if (k.id === "mc.fr.toMixed" || k.id === "mc.fr.toImp") assert.equal(q.c.filter((x) => fv(x) === fv(q.t.match(/^\[[^\]]+\]/)[0])).length, 1, tag);
    if (k.id === "mc.mult") { const n = Number(q.t.match(/중 (\d+)의/)[1]); assert.equal(q.c.filter((x) => Number(x) % n === 0).length, 1, tag); }
    if (k.id === "mc.range") {
      const [, lo, L, hi, H] = q.t.match(/중 (\d+) (이상|초과) (\d+) (이하|미만)/);
      const inR = (v) => (L === "이상" ? v >= +lo : v > +lo) && (H === "이하" ? v <= +hi : v < +hi);
      assert.equal(q.c.filter((x) => inR(Number(x))).length, 1, tag);
    }
    if (k.id === "mc.max.dec") { const v = q.c.map(Number), best = q.t.includes("큰") ? Math.max(...v) : Math.min(...v); assert.equal(Number(q.a), best, tag); }
    if (k.id === "mc.ratio.simple") { const [p, q2] = q.a.split(" : ").map(Number), [x, y] = q.t.match(/^(\d+) : (\d+)/).slice(1).map(Number); assert.ok(p * y === q2 * x && gcdT(p, q2) === 1, tag); }
  }
  const q = makeQuestion({ v: 2, kinds: ["mc.cmp.fsame"] }, seeded(3));
  assert.equal(q.s, q.t);   // 문장이라 " = ?" 없음
  assert.deepEqual(q.c, [">", "=", "<"]);   // 크기 비교는 보기 순서 그대로
});

test("객관식 차시 연결: 새 단원·차시, 확인 차시, 성취기준", () => {
  assert.deepEqual(kindsOf({ lessons: ["ic31-6:review"] }), ["mc.cmp.fsame", "mc.cmp.funit", "mc.cmp.dec1"]);
  assert.equal(packLabel({ lessons: ["jh32-5:cmp"] }), "3-2(지학사) 5단원 분수(7차시)");
  assert.deepEqual(lessonsOfUnit("cj41-2"), ["cj41-2:skip", "cj41-2:cmp", "cj41-2:review"]);
  assert.ok(kindsOf({ lessons: ["cj41-2:review"] }).includes("mc.cmp.big"));
  assert.deepEqual(lessonsOfUnit("cj51-4"), ["cj51-4:eq", "cj51-4:reduce", "cj51-4:lcd", "cj51-4:cmp", "cj51-4:fd", "cj51-4:review"]);
  assert.deepEqual(kindsOf({ lessons: ["6수04-04"] }), ["mc.chance"]);
  assert.ok(kindsOf({ lessons: ["4수01-02"] }).includes("mc.cmp.big") && kindsOf({ lessons: ["4수01-02"] }).includes("big.skip"));
  assert.deepEqual(lessonsOfSem("3cj2", 2).map((id) => id.split(":")[0]).filter((v, i, a) => a.indexOf(v) === i), ["cj232-1", "cj232-2", "cj232-3", "cj232-4", "cj232-5", "cj232-6"]);
  // 지도안으로 좁힌 차시
  assert.deepEqual(kindsOf({ lessons: ["cj42-2:s3"] }), ["fr.sub.msame.b"]);
  assert.deepEqual(kindsOf({ lessons: ["cj231-1:s1"] }), ["sub3.b0"]);
  assert.deepEqual(kindsOf({ lessons: ["cj232-1:m1"] }), ["mul.31.c0"]);
  assert.deepEqual(kindsOf({ lessons: ["cj232-2:21b"] }), ["div.21.n"]);
  assert.deepEqual(kindsOf({ lessons: ["cj251-5:sub3"] }), ["fr.sub.mdiff.b"]);
  assert.deepEqual(kindsOf({ lessons: ["jh42-1:s1"] }), ["fr.sub.same", "fr.sub.one"]);
  assert.deepEqual(kindsOf({ lessons: ["jh61-1:fn3"] }), ["fr.div.mn"]);
  for (let i = 0, r4 = seeded(64); i < 200; i++) for (const [id, p1, p2] of [["dec.mul.dn1", 1, 0], ["dec.mul.dn2", 2, 0], ["dec.mul.nd1", 0, 1], ["dec.mul.nd2", 0, 2]]) {
    const q = K(id).gen(r4), [x, y] = q.t.split(" × "), places = (v) => (v.split(".")[1] || "").length;
    assert.ok(places(x) === p1 && places(y) === p2, q.t);
    assert.ok(Math.abs(Number(q.a) - Number(x) * Number(y)) < 1e-9, q.t);
  }
  for (let i = 0, r6 = seeded(66); i < 300; i++) for (const id of ["dec.div.dn.e", "dec.div.dn.ne", "dec.div.dn.lt1", "dec.div.dn.z", "dec.div.dn.0"]) {
    const q = K(id).gen(r6), [x, k] = q.t.split(" ÷ "), a = Number(q.a), pl = (v) => (v.split(".")[1] || "").length;
    assert.ok(Math.abs(a * Number(k) - Number(x)) < 1e-9 && !x.endsWith("0") && x.includes("."), `${id} ${q.t} ${q.a}`);
    const digits = x.replace(".", "").replace(/^0+/, "");
    if (id === "dec.div.dn.e") assert.ok([...digits].every((c) => Number(c) % Number(k) === 0), q.t);
    if (id === "dec.div.dn.ne") assert.ok(a > 1 && ![...digits].every((c) => Number(c) % Number(k) === 0) && pl(q.a) === pl(x) && q.a.split(".")[1][0] !== "0", q.t);
    if (id === "dec.div.dn.lt1") assert.ok(a < 1, q.t);
    if (id === "dec.div.dn.z") assert.ok(pl(q.a) === pl(x) + 1, q.t);
    if (id === "dec.div.dn.0") assert.ok(q.a.split(".")[1][0] === "0" && a > 1, q.t);
  }
  for (let i = 0, r7 = seeded(67); i < 300; i++) {
    let q = K("dec.div.dd2").gen(r7), [x, y] = q.t.split(" ÷ "); assert.ok(x.split(".")[1]?.length === 2 && y.split(".")[1]?.length === 2 && Math.abs(Number(q.a) * Number(y) - Number(x)) < 1e-9, q.t);
    q = K("dec.div.ddx").gen(r7); [x, y] = q.t.split(" ÷ "); assert.ok(x.split(".")[1].length === 2 && y.split(".")[1].length === 1 && Math.abs(Number(q.a) * Number(y) - Number(x)) < 1e-9, q.t);
    q = K("dec.div.round").gen(r7); const [, A, k, pl] = q.t.match(/^([\d.]+) ÷ (\d+)의 몫을 반올림하여 소수 (첫째|둘째)/), p = pl === "첫째" ? 1 : 2;
    assert.ok(Math.abs(Number(q.a) - Math.round((Number(A) / Number(k)) * 10 ** p + 1e-9) / 10 ** p) < 1e-9, `${q.t} ${q.a}`);
    q = K("dec.div.rem").gen(r7); const [, tot, per] = q.t.match(/ ([\d.]+)[a-zA-Z]+[을를] 한 사람에게 (\d+)/);
    const rest = Number(tot) - Math.floor(Number(tot) / Number(per)) * Number(per); assert.ok(Math.abs(Number(q.a) - rest) < 1e-9 && rest > 0, `${q.t} ${q.a}`);
  }
  for (let i = 0, r5 = seeded(65); i < 200; i++) {
    const q = K("dec.mul.ddx").gen(r5), [x, y] = q.t.split(" × "), pl = [x, y].map((v) => (v.split(".")[1] || "").length).sort();
    assert.deepEqual(pl, [1, 2], q.t); assert.ok(Math.abs(Number(q.a) - Number(x) * Number(y)) < 1e-9, q.t);
  }
  const r2 = seeded(62), fv2 = (w, n, d) => +w + n / d;
  for (let i = 0; i < 200; i++) {
    let q = K("fr.add.diff.lt1").gen(r2); assert.ok(q.a[0] < q.a[1], q.t);
    q = K("fr.add.diff.gt1").gen(r2); assert.ok(q.a[0] > q.a[1], q.t);
    for (const [id, nb] of [["fr.sub.mdiff.nb", true], ["fr.sub.mdiff.b", false]]) {
      q = K(id).gen(r2); const m = q.t.match(/\[(\d+) (\d+)\/(\d+)\] − \[(\d+) (\d+)\/(\d+)\]/).slice(1).map(Number);
      assert.equal(m[1] / m[2] >= m[4] / m[5], nb, q.t); assert.ok(Math.abs(q.a[0] / q.a[1] - (fv2(m[0], m[1], m[2]) - fv2(m[3], m[4], m[5]))) < 1e-9, q.t);
    }
  }
  const r = seeded(61);
  for (let i = 0; i < 200; i++) {
    let q = K("fr.add.same.lt1").gen(r), [a, b] = q.t.match(/\[(\d+)\/(\d+)\] \+ \[(\d+)\//).slice(1).map(Number); void b;
    assert.ok(q.a[0] < q.a[1], q.t);
    q = K("fr.add.same.gt1").gen(r); assert.ok(q.a[0] > q.a[1], q.t);
    q = K("fr.sub.msame.nb").gen(r); let m = q.t.match(/\[\d+ (\d+)\/\d+\] − \[\d+ (\d+)\//); assert.ok(+m[1] >= +m[2], q.t);
    q = K("fr.sub.msame.b").gen(r); m = q.t.match(/\[\d+ (\d+)\/\d+\] − \[\d+ (\d+)\//); assert.ok(+m[1] < +m[2], q.t);
    void a;
  }
});

// ── 도형 그림 문제(quiz-kinds-geo.js): 답이 그림 치수와 맞는지
test("도형 그림 문제: 그림 설명 q.g 와 답이 맞고, 단위·차시 연결", () => {
  const r = seeded(71), geo = KINDS.filter((k) => k.id.startsWith("g.") && k.id !== "g.view");   // g.view 는 객관식(아래 따로)
  assert.equal(geo.length, 28);
  const want = {
    rect: (g, t) => (t.includes("둘레") ? 2 * (g.w + g.h) : g.w * g.h), reg: (g) => g.n * g.s, para: (g) => g.b * g.h, tri: (g) => (g.b * g.h) / 2,
    trap: (g) => ((g.a + g.b) * g.h) / 2, rhom: (g) => (g.p * g.q) / 2, angt: (g) => 180 - g.a - g.b, angq: (g) => g.C, angl: (g) => 180 - g.x,
    circ: (g, t) => (t.includes("반지름은") ? g.r : t.includes("지름은") ? 2 * g.r : t.includes("원의 원주") ? 2 * g.r * 3.14 : g.r * g.r * 3.14),
    box: (g, t) => (t.includes("부피") ? g.a * g.b * g.c : 2 * (g.a * g.b + g.b * g.c + g.c * g.a)), cubes: (g) => g.m.reduce((x, y) => x + y, 0),
    top: (g) => g.m.flat().reduce((x, y) => x + y, 0), sym: (g) => (g.ask === "roof" ? 5 * g.k : g.wall),
    psym: (g) => (g.ask === "ang" ? g.ang : g[g.ask]), net: (g) => g[g.ask],
    pnet: (g) => (g.ask === "strip" ? g.n * g.s : g[g.ask]), cnet: (g) => (g.ask === "w" ? 2 * g.r * 3.14 : g.r),
    pic: (g, t) => { if (t.includes("모두")) return g.v.reduce((x, y) => x + y, 0); const m = t.match(/요\. (.+?)[은는] (.+?)보다/); if (m) return g.v[g.cats.indexOf(m[1])] - g.v[g.cats.indexOf(m[2])]; return g.v[g.cats.indexOf(t.match(/요\. (.+?)의 /)[1])]; },
    band: (g, t) => (g.miss >= 0 ? 100 - g.pct.reduce((x, y, i) => x + (i === g.miss ? 0 : y), 0) : (Number(t.match(/학생 (\d+)명/)[1]) * g.pct[g.cats.findIndex((c) => t.includes(` ${c}을`) || t.includes(` ${c}를`))]) / 100),
    pie: (g, t) => (g.miss >= 0 ? 100 - g.pct.reduce((x, y, i) => x + (i === g.miss ? 0 : y), 0) : (Number(t.match(/학생 (\d+)명/)[1]) * g.pct[g.cats.findIndex((c) => t.includes(` ${c}을`) || t.includes(` ${c}를`))]) / 100),
    cong: (g, t) => { const L2 = ["ㄹ", "ㅁ", "ㅂ"], m = t.match(/변 (.)(.)은/); if (m) { const i = L2.indexOf(m[1]), j = L2.indexOf(m[2]); return g.s[[[0, 1], [1, 2], [2, 0]].findIndex(([x, y]) => (x === i && y === j) || (x === j && y === i))]; } return g.ang[L2.indexOf(t.match(/각 .(.).은/)[1])]; },
    bar: (g, t) => { if (t.includes("모두")) return g.v.reduce((x, y) => x + y, 0); if (t.includes("가장")) return Math.max(...g.v); const [, a, b] = t.match(/요\. (.+?)[을를] 고른 학생은 (.+?)[을를] 고른/); return g.v[g.cats.indexOf(a)] - g.v[g.cats.indexOf(b)]; },
    lineg: (g, t) => { if (t.includes("가장")) return Math.max(...g.v); const m = t.match(/요\. (\S+?)[과와] (\S+?)의 차/); if (m) return Math.abs(g.v[g.xs.indexOf(m[1])] - g.v[g.xs.indexOf(m[2])]); return g.v[g.xs.indexOf(t.match(/요\. (\S+?)에는/)[1])]; },
  };
  for (const k of geo) for (let i = 0; i < 300; i++) {
    const q = makeQuestion({ v: 2, kinds: [k.id] }, r), tag = `${k.id} ${JSON.stringify(q.g)} ${q.a}`;
    assert.ok(q.g && want[q.g.t], tag);
    assert.ok(Math.abs(Number(q.a) - want[q.g.t](q.g, q.t)) < 1e-9, tag);
    assert.ok(Number.isInteger(Number(q.a)) || q.f === "dec", tag);
    assert.ok(typeof q.u === "string" && q.s === q.t, tag);   // 단위 글자, 문장이라 " = ?" 없음
    assert.ok(isRight(q, String(q.a)), tag);
    if (q.g.t === "angq") assert.ok([q.g.A, q.g.B, q.g.C, q.g.D].every((v) => v >= 50 && v <= 140) && q.g.A + q.g.B + q.g.C + q.g.D === 360, tag);
    if (q.g.t === "angt") assert.ok(180 - q.g.a - q.g.b >= 30, tag);
    if (q.g.t === "trap") assert.ok(q.g.a < q.g.b, tag);
  }
  assert.deepEqual(kindsOf({ lessons: ["jh32-2:r"] }), ["g.circ.r"]);
  assert.deepEqual(kindsOf({ lessons: ["ic62-3:count"] }), ["g.cubes", "g.cubes.top"]);
  assert.ok(kindsOf({ lessons: ["cj41-1:t3"] }).includes("g.ang.tri") && kindsOf({ lessons: ["cj62-5:a"] }).includes("g.circ.a"));
  assert.ok(kindsOf({ lessons: ["6수03-09"] }).includes("g.cubes"));
});

// ── 빈칸(□) 채우기(quiz-kinds-box.js, 1~2학년)
test("빈칸 채우기: □ 에 답을 넣으면 식이 맞고, 문구에 \" = ?\" 없음, 1~2학년 빈 차시 연결", () => {
  const r = seeded(81), bx = KINDS.filter((k) => k.id.startsWith("box."));
  assert.equal(bx.length, 9);
  const ev = (e) => Number(Function(`return (${e.replaceAll("−", "-").replaceAll("×", "*")})`)());
  for (const k of bx) for (let i = 0; i < 300; i++) {
    const q = makeQuestion({ v: 2, kinds: [k.id] }, r), tag = `${k.id}: ${q.s} → ${q.a}`;
    assert.ok(Number.isInteger(q.a) && q.a > 0 && q.a < 100, tag);
    assert.ok(!q.s.endsWith(" = ?"), tag);
    const t = q.t.replace("□", String(q.a));
    const eqs = [...t.matchAll(/([\d +−×]+) = ([\d +−×]+)/g)];
    for (const [, L, R] of eqs) assert.equal(ev(L), ev(R), tag);   // 식(…이면 … 두 개 모두)
    let m;
    if ((m = t.match(/^(\d+)[과와] (\d+)[을를] 모으면 (\d+)$/))) assert.equal(+m[1] + +m[2], +m[3], tag);
    if ((m = t.match(/^(\d+)[을를] 가르면 (\d+)[과와] (\d+)$/))) assert.equal(+m[2] + +m[3], +m[1], tag);
    if ((m = t.match(/^(\d+)씩 (\d+)묶음은 (\d+)$/))) assert.equal(+m[1] * +m[2], +m[3], tag);
    if ((m = t.match(/^(\d+)의 (\d+)배는 (\d+)$/))) assert.equal(+m[1] * +m[2], +m[3], tag);
    if ((m = t.match(/^(\d+)씩 (\d+)묶음은 \d+의 (\d+)배$/))) assert.equal(+m[2], +m[3], tag);
    if ((m = t.match(/^(\d+)씩 뛰어 세면 ([\d, ]+)$/))) m[2].split(", ").forEach((v, j) => assert.equal(+v, +m[1] * (j + 1), tag));
    if (k.id.startsWith("box.") && ["box.gather", "box.split", "box.count", "box.times"].includes(k.id)) assert.ok(/^\d/.test(q.t), tag);
    if (k.id === "box.mulword") { const [x, y] = [...q.t.matchAll(/(\d+)/g)].map((v) => +v[1]); assert.equal(x * y, q.a, tag); }
  }
  for (const id of ["m11-3:gather", "m21-3:rel", "m21-3:box", "m21-6:count", "m21-6:times", "m22-2:solve"]) assert.ok(kindsOf({ lessons: [id] }).every((k) => k.startsWith("box.")) && kindsOf({ lessons: [id] }).length, id);
  assert.ok(kindsOf({ lessons: ["m11-3:review"] }).includes("box.gather"));
  const empty = CURRICULUM.filter((g) => g.grade <= 2).flatMap((g) => g.sems.flatMap((s2) => s2.units.flatMap((u) => u.lessons.filter((l) => !l.kinds.length))));
  assert.deepEqual(empty, []);   // 1~2학년 표에 문제 없는 차시가 남지 않음
});

test("합동: 표시한 세 각의 합 180, 세 변으로 삼각형이 됨", () => {
  const r = seeded(91);
  for (let i = 0; i < 300; i++) {
    const q = K("g.cong").gen(r);
    const [a, b, c] = q.g.s; assert.ok(a + b > c && b + c > a && c + a > b, JSON.stringify(q.g));
    if (q.g.ang) assert.equal(q.g.ang.reduce((x, y) => x + y, 0), 180, JSON.stringify(q.g));
  }
});

// ── 이야기 문제(quiz-kinds-word.js)
test("이야기 문제: 답이 문장의 수로 다시 계산한 값과 같고, 문제 해결·확인 차시와 성취기준에만", () => {
  const r = seeded(92), ws = KINDS.filter((k) => k.id.startsWith("w."));
  assert.equal(ws.length, 19);
  for (const k of ws) for (let i = 0; i < 300; i++) {
    const q = makeQuestion({ v: 2, kinds: [k.id] }, r), tag = `${k.id}: ${q.s} → ${q.a}`;
    assert.ok(q.s.endsWith("?") && q.s === q.t, tag);
    assert.ok(isRight(q, q.f === "frac" ? `${q.a[0]}/${q.a[1]}` : String(q.a)), tag);
    if (!q.f) assert.ok(Number.isInteger(q.a) && q.a > 0, tag);
    assert.ok(!/[을를][을를] |[은는][은는] |[과와][과와] /.test(q.t), tag);   // 조사가 겹치지 않음("서준이가"처럼 이름+가 는 맞음)
    const n = [...q.t.replace(/,(\d{3})/g, "$1").matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
    if (k.id.startsWith("w.add")) assert.equal(q.a, n[0] + n[1], tag);
    if (k.id.startsWith("w.sub")) assert.equal(q.a, n[0] - n[1], tag);
    if (k.id.startsWith("w.mul")) assert.equal(q.a, n[0] * n[1], tag);
    if (k.id === "w.dec.mul") assert.ok(Math.abs(Number(q.a) - n[0] * n[1]) < 1e-9, tag);
    if (k.id === "w.dec.div") assert.ok(Math.abs(Number(q.a) * n[1] - n[0]) < 1e-9, tag);
  }
  assert.ok(!kindsOf({ lessons: ["jh51-5:a1"] }).some((k) => k.startsWith("w.")));   // 계산 차시에는 넣지 않음
  assert.ok(kindsOf({ lessons: ["cj32-2:review"] }).includes("w.divr"));
  assert.ok(kindsOf({ lessons: ["4수01-04"] }).includes("w.mul22"));
});

test("위·앞·옆에서 본 모양: 보기 중 정답이 정확히 하나, 뒷줄이 앞줄보다 낮지 않음(숨은 칸 없음)", () => {
  const r = seeded(93), key = (v) => JSON.stringify(v);
  const view = (m, d) => (d === "앞" ? m[0].map((f, i) => Math.max(f, m[1][i])) : d === "옆" ? [Math.max(...m[0]), Math.max(...m[1])] : m.map((row) => row.map((v) => (v ? 1 : 0))));
  for (let i = 0; i < 300; i++) {
    const q = K("g.view").gen(r), g = q.g, tag = JSON.stringify(g);
    assert.ok(g.m[1].every((b, j) => b >= g.m[0][j] && b >= 1), tag);
    const right = view(g.m, g.dir);
    assert.equal(g.opts.filter((o) => key(o) === key(right)).length, 1, tag);
    assert.equal(q.a, q.c[g.opts.findIndex((o) => key(o) === key(right))], tag);
    assert.equal(new Set(g.opts.map(key)).size, g.opts.length, tag);
    assert.ok(isRight(q, q.a), tag);
  }
  assert.ok(kindsOf({ lessons: ["cj62-2:review"] }).includes("g.view"));
  assert.ok(kindsOf({ lessons: ["ic52-3:review"] }).includes("g.psym"));
  assert.deepEqual(kindsOf({ lessons: ["cj52-5:net"] }), ["g.net"]);
  assert.deepEqual(kindsOf({ lessons: ["6수04-02"] }), ["g.band", "g.pie"]);
});

test("각기둥·각뿔 구성 요소 수, 전개도·그림그래프 차시 연결", () => {
  const r = seeded(57), N = { 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8 };
  for (let i = 0; i < 300; i++) {
    const q = K("solid.count").gen(r), [, c, solid, part] = q.t.match(/^(.)각(기둥|뿔)의 (꼭짓점|면|모서리)/), n = N[c];
    assert.equal(q.a, solid === "기둥" ? { 꼭짓점: 2 * n, 면: n + 2, 모서리: 3 * n }[part] : { 꼭짓점: n + 1, 면: n + 1, 모서리: 2 * n }[part], q.t);
    const p = K("g.pic").gen(r);
    assert.ok(p.g.v.every((v) => v >= 11 && v <= 48) && new Set(p.g.v).size === 4 && Number(p.a) > 0, JSON.stringify(p));
  }
  assert.deepEqual(kindsOf({ lessons: ["cj61-2:net"] }), ["g.pnet"]);
  assert.deepEqual(kindsOf({ lessons: ["ic62-6:net"] }), ["g.cnet"]);
  assert.ok(kindsOf({ lessons: ["cj261-2:review"] }).includes("solid.count"));
  assert.deepEqual(kindsOf({ lessons: ["jh32-6:use"] }), ["g.pic"]);
  assert.deepEqual(kindsOf({ lessons: ["4수04-01"] }), ["g.pic", "g.bar"]);
  assert.deepEqual(kindsOf({ lessons: ["6수03-08"] }), ["g.cnet"]);
});
test("정답 글자·학생에게 보낼 문제·답 다듬기(섬피스에서 옮김)", async () => {
  const { answerText, publicQuestion, cleanAnswer, makeQuestions } = await import("./quiz.js");
  assert.equal(answerText({ a: 15 }), "15");
  assert.equal(answerText({ f: "dec", a: "2.4" }), "2.4");
  assert.equal(answerText({ f: "frac", a: [29, 12] }), "2 5/12");
  assert.equal(answerText({ f: "frac", a: [29, 12] }, { rich: true }), "[2 5/12]");
  assert.equal(answerText({ f: "frac", a: [5, 12] }), "5/12");
  assert.equal(answerText({ f: "frac", a: [8, 4] }), "2");
  assert.equal(answerText({ f: "two", a: [4, 15], u: ["시간", "분"] }), "4시간 15분");
  assert.equal(answerText({ f: "choice", a: ">" }), ">");
  const r = seeded(5);
  for (const q of makeQuestions({ v: 2, kinds: KINDS.map((k) => k.id) }, 50, r).concat(KINDS.map((k) => makeQuestion({ v: 2, kinds: [k.id] }, r)))) {
    const p = publicQuestion(q, 7);
    assert.ok(!("a" in p) && !("k" in p) && p.n === 7 && p.s === q.s, q.k);
    for (const k of ["f", "u", "c", "g"]) if (q[k] !== undefined) assert.deepEqual(p[k], q[k], q.k);
    assert.ok(isRight(q, cleanAnswer(q.f === "frac" ? { w: "", n: String(q.a[0]), d: String(q.a[1]) } : q.f === "two" ? q.a.map(String) : String(q.a))), q.k);
    assert.ok(answerText(q).length > 0, q.k);
  }
  assert.ok(!("n" in publicQuestion({ t: "1 + 1", a: 2 })));
  assert.equal(publicQuestion({ t: "1 + 1", a: 2 }).s, "1 + 1 = ?");
  assert.equal(cleanAnswer("1".repeat(80)).length, 60);   // 단답(문제 꾸러미) 60자까지
  assert.deepEqual(cleanAnswer([1, 2, 3]), ["1", "2"]);
  assert.equal(makeQuestions({ v: 2, kinds: ["add.le9"] }, 999).length, 50);
});

test("도형 개념·규칙·대응 유형(2026-12-19): 정답·보기·성취기준 연결", () => {
  const r = seeded(11);
  for (const id of ["sh.line", "ang.kind", "sh.perp", "sh.move", "sh.ptmove", "tri.iso", "tri.kind", "quad.kind", "poly", "poly.fill", "pat.seq", "pat.calc", "rel.corr", "solid.box", "solid.round"]) {
    for (let i = 0; i < 500; i++) {
      const q = K(id).gen(r);
      if (q.f === "choice") assert.ok(q.c.includes(q.a) && new Set(q.c).size === q.c.length, `${id}: ${q.t}`);
      else assert.ok(Number.isInteger(q.a) && q.a >= 0, `${id}: ${q.t} = ${q.a}`);
    }
  }
  // 삼각형 분류가 맞는지(세 번째 각으로 확인)
  for (let i = 0; i < 300; i++) {
    const q = K("tri.kind").gen(r), [x, y] = q.t.match(/\d+/g).map(Number), z = 180 - x - y;
    assert.equal(q.a, Math.max(x, y, z) === 90 ? "직각삼각형" : Math.max(x, y, z) > 90 ? "둔각삼각형" : "예각삼각형");
  }
  const empty = CURRICULUM.filter((g) => g.std).flatMap((g) => g.sems.flatMap((s) => s.units)).filter((u) => !lessonsOfUnit(u.id).length).map((u) => u.id);
  assert.deepEqual(empty, []);
});
