// 쌤허브 문제 만들기: 도형 개념·규칙·대응 문제 유형(순수 함수, 2026-12-19). quiz-kinds.js 가 이 목록을 합친다.
// 성취기준 3~4학년 "도형의 기초·평면도형의 이동·여러 가지 삼각형·사각형·다각형", "규칙을 수나 식으로", 5~6학년 "대응 관계"에서
// 숫자로 답하거나(정수) 보기에서 고르는(f "choice") 문제를 낸다. 그림 없이 글로만 낸다(학생 화면 글자 20px).
// 틀린 보기는 자주 하는 착각으로(예: 예각↔둔각, 직선↔반직선, 평행사변형↔사다리꼴).
// 서버 사본: supabase/functions/_shared/quiz-kinds-shape.js (똑같아야 함)

const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];

/** 보기 섞기(정답 포함, 겹침 없이). keep 이면 순서 그대로 */
function choiceQ(t, a, options, r, keep = false) {
  const c = [a];
  for (const w of options) if (!c.includes(w)) c.push(w);
  if (!keep) for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  return { t, a, c, f: "choice" };
}

const ARROW = ["↑", "→", "↓", "←"];   // 시계 방향 순서
const POLY = { 3: "삼각형", 4: "사각형", 5: "오각형", 6: "육각형", 7: "칠각형", 8: "팔각형", 9: "구각형", 10: "십각형" };

export const KINDS_SHAPE = [
  // 4수03-01 직선·선분·반직선
  { id: "sh.line", label: "직선, 선분, 반직선", ex: "양쪽으로 끝없이 늘인 곧은 선은?", gen: (r) => {
    const k = int(r, 0, 3);
    if (k === 3) {   // 한 직선 위 점 n개로 생기는 선분 수
      const n = int(r, 3, 6);
      return { t: `한 직선 위에 점 ${n}개가 있어요. 두 점을 이어 만들 수 있는 선분은 모두 몇 개일까요?`, a: (n * (n - 1)) / 2 };
    }
    const Q = [
      ["두 점을 곧게 이은 선은?", "선분"],
      ["한 점에서 시작하여 한쪽으로 끝없이 늘인 곧은 선은?", "반직선"],
      ["선분을 양쪽으로 끝없이 늘인 곧은 선은?", "직선"],
    ][k];
    return choiceQ(Q[0], Q[1], ["선분", "반직선", "직선"], r, true);
  } },
  // 4수03-02 예각·직각·둔각
  { id: "ang.kind", label: "예각, 직각, 둔각 알기", ex: "130°는 어떤 각일까요?", gen: (r) => {
    const k = int(r, 0, 4);
    const deg = k === 0 ? 90 : k <= 2 ? int(r, 2, 17) * 5 : int(r, 19, 35) * 5;
    const a = deg === 90 ? "직각" : deg < 90 ? "예각" : "둔각";
    return choiceQ(`${deg}°인 각은 예각, 직각, 둔각 중 어느 것일까요?`, a, ["예각", "직각", "둔각"], r, true);
  } },
  // 4수03-03 수직과 평행
  { id: "sh.perp", label: "수직과 평행", ex: "직사각형에서 평행한 변은 몇 쌍?", gen: (r) => {
    const k = int(r, 0, 4);
    if (k === 0) return choiceQ("두 직선이 만나서 이루는 각이 직각일 때, 두 직선은 서로 어떤 관계일까요?", "수직", ["수직", "평행"], r, true);
    if (k === 1) return choiceQ("한 평면 위에서 아무리 늘여도 서로 만나지 않는 두 직선은 어떤 관계일까요?", "평행", ["수직", "평행"], r, true);
    const [name, pairs, perp] = pick(r, [["직사각형", 2, 2], ["정사각형", 2, 2], ["정육각형", 3, 0]]);
    if (k === 2 || !perp) return { t: `${name}에서 서로 평행한 변은 모두 몇 쌍일까요?`, a: pairs };
    return { t: `${name}의 한 변과 수직인 변은 몇 개일까요?`, a: perp };
  } },
  // 4수03-04 밀기·뒤집기·돌리기
  { id: "sh.move", label: "밀기, 뒤집기, 돌리기(화살표 방향)", ex: "↑를 시계 방향으로 90°만큼 돌리면?", gen: (r) => {
    const i = int(r, 0, 3), from = ARROW[i], k = int(r, 0, 4);
    if (k === 4) {   // 같은 돌리기
      const d = pick(r, [90, 180, 270]);
      return { t: `도형을 시계 방향으로 ${d}°만큼 돌린 모양은 시계 반대 방향으로 몇 °만큼 돌린 모양과 같을까요?`, a: 360 - d, u: "°" };
    }
    let t, a;
    if (k === 0) { const d = pick(r, [90, 180, 270]); t = `화살표(${from})를 시계 방향으로 ${d}°만큼 돌리면 어느 쪽을 가리킬까요?`; a = ARROW[(i + d / 90) % 4]; }
    else if (k === 1) { const d = pick(r, [90, 180, 270]); t = `화살표(${from})를 시계 반대 방향으로 ${d}°만큼 돌리면 어느 쪽을 가리킬까요?`; a = ARROW[(i - d / 90 + 8) % 4]; }
    else if (k === 2) { const lr = pick(r, ["오른쪽", "왼쪽"]); t = `화살표(${from})를 ${lr}으로 뒤집으면 어느 쪽을 가리킬까요?`; a = from === "→" ? "←" : from === "←" ? "→" : from; }
    else { const ud = pick(r, ["위쪽", "아래쪽"]); t = `화살표(${from})를 ${ud}으로 뒤집으면 어느 쪽을 가리킬까요?`; a = from === "↑" ? "↓" : from === "↓" ? "↑" : from; }
    return { t, a, c: [...ARROW], f: "choice" };
  } },
  // 4수03-05 점의 이동
  { id: "sh.ptmove", label: "점의 이동(몇 칸 옮겼나)", ex: "오른쪽으로 7칸, 왼쪽으로 3칸 → 처음보다 오른쪽으로 □칸", gen: (r) => {
    if (r() < 0.5) {
      const a = int(r, 4, 9), b = int(r, 1, a - 1);
      return { t: `점을 오른쪽으로 ${a}칸 옮긴 다음 다시 왼쪽으로 ${b}칸 옮겼어요. 처음 자리보다 오른쪽으로 몇 칸 옮겨졌을까요?`, a: a - b };
    }
    const a = int(r, 2, 6), b = int(r, 2, 6), cm = pick(r, [1, 2]);
    return { t: `모눈 한 칸이 ${cm}cm인 모눈종이에서 점을 위쪽으로 ${a}칸, 오른쪽으로 ${b}칸 옮겼어요. 점이 움직인 거리는 모두 몇 cm일까요?`, a: (a + b) * cm, u: "cm" };
  } },
  // 4수03-08 이등변삼각형·정삼각형
  { id: "tri.iso", label: "이등변삼각형·정삼각형의 각과 둘레", ex: "이등변삼각형의 꼭지각이 40°일 때 한 밑각은?", gen: (r) => {
    const k = int(r, 0, 3);
    if (k === 0) { const top = int(r, 2, 16) * 10; return { t: `이등변삼각형에서 길이가 같은 두 변 사이의 각이 ${top}°예요. 나머지 두 각 중 한 각의 크기는 몇 °일까요?`, a: (180 - top) / 2, u: "°" }; }
    if (k === 1) { const base = int(r, 3, 8) * 10; return { t: `이등변삼각형에서 크기가 같은 두 각이 각각 ${base}°예요. 나머지 한 각의 크기는 몇 °일까요?`, a: 180 - base * 2, u: "°" }; }
    if (k === 2) { const s = int(r, 3, 15); return r() < 0.5 ? { t: `한 변이 ${s}cm인 정삼각형의 세 변의 길이의 합은 몇 cm일까요?`, a: s * 3, u: "cm" } : { t: `세 변의 길이의 합이 ${s * 3}cm인 정삼각형의 한 변은 몇 cm일까요?`, a: s, u: "cm" }; }
    const s = int(r, 5, 12), b = int(r, 3, s + 3);
    return { t: `길이가 같은 두 변이 각각 ${s}cm이고 나머지 한 변이 ${b}cm인 이등변삼각형의 세 변의 길이의 합은 몇 cm일까요?`, a: s * 2 + b, u: "cm" };
  } },
  // 4수03-09 직각·예각·둔각삼각형
  { id: "tri.kind", label: "예각삼각형, 직각삼각형, 둔각삼각형", ex: "두 각이 30°, 50°인 삼각형은?", gen: (r) => {
    const kind = int(r, 0, 2);
    let x, y, z;
    if (kind === 1) { x = int(r, 2, 7) * 10; y = 90 - x; }   // 직각
    else if (kind === 2) { z = int(r, 10, 14) * 10; x = int(r, 2, Math.floor((180 - z) / 10) - 2) * 10; y = 180 - z - x; }   // 둔각: 남은 각이 둔각
    else { do { x = int(r, 4, 8) * 10; y = int(r, 4, 8) * 10; } while (180 - x - y >= 90 || 180 - x - y <= 0); }   // 예각
    const a = ["예각삼각형", "직각삼각형", "둔각삼각형"][kind];
    return choiceQ(`삼각형의 두 각이 ${x}°, ${y}°예요. 이 삼각형은 어떤 삼각형일까요?`, a, ["예각삼각형", "직각삼각형", "둔각삼각형"], r, true);
  } },
  // 4수03-10 여러 가지 사각형
  { id: "quad.kind", label: "여러 가지 사각형", ex: "마주 보는 두 쌍의 변이 평행한 사각형은?", gen: (r) => {
    const k = int(r, 0, 6);
    const all = ["사다리꼴", "평행사변형", "마름모", "직사각형", "정사각형"];
    if (k === 0) return choiceQ("평행한 변이 한 쌍이라도 있는 사각형을 무엇이라고 할까요?", "사다리꼴", all, r);
    if (k === 1) return choiceQ("마주 보는 두 쌍의 변이 서로 평행한 사각형을 무엇이라고 할까요?", "평행사변형", all, r);
    if (k === 2) return choiceQ("네 변의 길이가 모두 같은 사각형을 무엇이라고 할까요?", "마름모", all, r);
    if (k === 3) return choiceQ("네 각이 모두 직각이고 네 변의 길이가 모두 같은 사각형은?", "정사각형", all, r);
    if (k === 4) { const a = int(r, 5, 13) * 10; return { t: `평행사변형의 한 각이 ${a}°예요. 이웃한 각의 크기는 몇 °일까요?`, a: 180 - a, u: "°" }; }
    if (k === 5) { const s = int(r, 4, 15); return { t: `한 변이 ${s}cm인 마름모의 네 변의 길이의 합은 몇 cm일까요?`, a: s * 4, u: "cm" }; }
    const a = int(r, 4, 15), b = int(r, 3, 12);
    return { t: `평행사변형의 이웃한 두 변이 ${a}cm, ${b}cm예요. 네 변의 길이의 합은 몇 cm일까요?`, a: (a + b) * 2, u: "cm" };
  } },
  // 4수03-11 다각형과 정다각형
  { id: "poly", label: "다각형 이름, 대각선의 수", ex: "변이 7개인 다각형은? / 육각형의 대각선은 몇 개?", gen: (r) => {
    const n = int(r, 4, 8), k = int(r, 0, 2);
    if (k === 0) return choiceQ(`변이 ${n}개인 다각형의 이름은?`, POLY[n], [POLY[n - 1], POLY[n + 1], POLY[n + 2]], r);
    if (k === 1) return { t: `${POLY[n]}의 대각선은 모두 몇 개일까요?`, a: (n * (n - 3)) / 2 };
    return { t: `${POLY[n]}의 꼭짓점은 몇 개일까요?`, a: n };
  } },
  // 4수03-12 모양 만들기와 채우기
  { id: "poly.fill", label: "모양 조각으로 채우기", ex: "정육각형을 정삼각형 몇 개로 채울 수 있나?", gen: (r) => {
    const Q = pick(r, [
      () => ({ t: "크기가 같은 정삼각형 조각으로 정육각형 하나를 빈틈없이 채우려면 몇 개가 필요할까요?", a: 6 }),
      () => ({ t: "크기가 같은 정삼각형 조각 3개를 이어 붙여 만들 수 있는 사각형은?", a: "사다리꼴", c: ["사다리꼴", "직사각형", "정사각형", "마름모"], f: "choice" }),
      () => ({ t: "크기가 같은 정삼각형 조각 2개를 이어 붙여 만든 사각형은?", a: "마름모", c: ["사다리꼴", "직사각형", "정사각형", "마름모"], f: "choice" }),
      () => { const n = int(r, 2, 5); return { t: `한 변이 1cm인 정사각형 조각으로 한 변이 ${n}cm인 정사각형을 빈틈없이 채우려면 몇 개가 필요할까요?`, a: n * n }; },
      () => { const a = int(r, 2, 6), b = int(r, 2, 6); return { t: `한 변이 1cm인 정사각형 조각으로 가로 ${a}cm, 세로 ${b}cm인 직사각형을 빈틈없이 채우려면 몇 개가 필요할까요?`, a: a * b }; },
    ]);
    return Q();
  } },
  // 4수02-01 변화 규칙 — 수의 배열
  { id: "pat.seq", label: "수의 배열에서 규칙 찾기", ex: "3, 7, 11, 15, □", gen: (r) => {
    let s;
    if (r() < 0.7) { const a = int(r, 1, 50), d = int(r, 2, 12) * (r() < 0.25 ? -1 : 1), st = d < 0 ? a + 60 : a; s = [0, 1, 2, 3, 4].map((i) => st + d * i); }
    else { const a = int(r, 1, 5), q = pick(r, [2, 3]); s = [0, 1, 2, 3, 4].map((i) => a * q ** i); }
    const hole = r() < 0.7 ? 4 : int(r, 1, 3);
    return { t: `규칙을 찾아 □에 알맞은 수를 구하세요: ${s.map((v, i) => (i === hole ? "□" : v)).join(", ")}`, a: s[hole] };
  } },
  // 4수02-02 계산식의 배열에서 규칙
  { id: "pat.calc", label: "계산식의 배열에서 규칙 찾기", ex: "101+201=302, 111+211=322, 121+221=342 다음은?", gen: (r) => {
    if (r() < 0.5) {
      const a = int(r, 1, 3) * 100 + 1, b = a + 100, d = pick(r, [10, 100]);
      const rows = [0, 1, 2].map((i) => `${a + d * i} + ${b + d * i} = ${a + b + 2 * d * i}`);
      return { t: `규칙에 따라 다음 계산식의 값을 구하세요: ${rows.join(", ")}, ${a + d * 3} + ${b + d * 3} = □`, a: a + b + 6 * d };
    }
    const m = pick(r, [11, 101]), base = int(r, 1, 4);
    const rows = [0, 1, 2].map((i) => `${base + i} × ${m} = ${(base + i) * m}`);
    return { t: `규칙에 따라 다음 계산식의 값을 구하세요: ${rows.join(", ")}, ${base + 3} × ${m} = □`, a: (base + 3) * m };
  } },
  // 6수02-01 대응 관계 / 4수02-01 두 양의 관계
  { id: "rel.corr", label: "대응 관계(□와 △)", ex: "△ = □ × 4일 때 □가 7이면 △는?", gen: (r) => {
    const k = int(r, 0, 3);
    if (k === 0) { const m = int(r, 2, 9), x = int(r, 3, 15); return { t: `△ = □ × ${m} 인 대응 관계에서 □가 ${x}일 때 △는 얼마일까요?`, a: m * x }; }
    if (k === 1) { const c = int(r, 2, 20), x = int(r, 3, 30); return { t: `△ = □ + ${c} 인 대응 관계에서 △가 ${x + c}일 때 □는 얼마일까요?`, a: x }; }
    if (k === 2) { const n = int(r, 3, 12); return { t: `탁자 1개에 의자가 4개씩 놓여 있어요. 탁자가 ${n}개일 때 의자는 몇 개일까요?`, a: 4 * n }; }
    const m = int(r, 2, 6), pairs = [1, 2, 3].map((x) => `□=${x} → △=${x * m}`), x = int(r, 6, 12);
    return { t: `${pairs.join(", ")} 처럼 변할 때 □가 ${x}이면 △는 얼마일까요?`, a: x * m };
  } },
  // 6수03-03 직육면체와 정육면체
  { id: "solid.box", label: "직육면체·정육면체의 면, 모서리, 꼭짓점", ex: "직육면체의 모서리는 몇 개?", gen: (r) => {
    const name = pick(r, ["직육면체", "정육면체"]), k = int(r, 0, 4);
    if (k <= 2) { const [what, n] = [["면은", 6], ["모서리는", 12], ["꼭짓점은", 8]][k]; return { t: `${name}의 ${what} 모두 몇 개일까요?`, a: n }; }
    if (k === 3) { const e = int(r, 2, 12); return { t: `한 모서리가 ${e}cm인 정육면체의 모든 모서리의 길이의 합은 몇 cm일까요?`, a: e * 12, u: "cm" }; }
    return { t: `${name}에서 한 면과 수직인 면은 몇 개일까요?`, a: 4 };
  } },
  // 6수03-07 원기둥, 원뿔, 구
  { id: "solid.round", label: "원기둥, 원뿔, 구 알기", ex: "밑면이 1개이고 뾰족한 꼭짓점이 있는 입체도형은?", gen: (r) => {
    const all = ["원기둥", "원뿔", "구"];
    const Q = pick(r, [
      () => choiceQ("두 밑면이 서로 평행하고 합동인 원으로 된 입체도형은?", "원기둥", all, r, true),
      () => choiceQ("밑면이 원 1개이고 뾰족한 꼭짓점이 있는 입체도형은?", "원뿔", all, r, true),
      () => choiceQ("어느 방향에서 보아도 원 모양인 입체도형은?", "구", all, r, true),
      () => { const d = int(r, 2, 10); return { t: `반지름이 ${d}cm인 구의 지름은 몇 cm일까요?`, a: d * 2, u: "cm" }; },
      () => ({ t: "원기둥의 밑면은 몇 개일까요?", a: 2 }),
      () => ({ t: "원뿔의 꼭짓점은 몇 개일까요?", a: 1 }),
    ]);
    return Q();
  } },
];
