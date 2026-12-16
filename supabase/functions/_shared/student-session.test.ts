// 학생 세션(학생별 입장 · 학급으로 입장) 시험. DB 대신 가짜 클라이언트를 쓴다.
// 실행: node --experimental-strip-types --test supabase/functions/_shared/student-session.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { appsAllowClass, contentAllowed, findSession, type StudentSession } from "./student-session.ts";
import { APP_ENTRY_ID, classLabel, tokenHash } from "./student.ts";

const KEY = "test-key";
const T = "11111111-1111-4111-8111-111111111111";
const C = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", C2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const FLOW = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const TOKEN = "A".repeat(43), TOKEN2 = "B".repeat(43);
const soon = () => new Date(Date.now() + 10 * 60_000).toISOString();
const later = () => new Date(Date.now() + 3 * 3600_000).toISOString();
const past = () => new Date(Date.now() - 60_000).toISOString();

// ── 가짜 Supabase 클라이언트: from(표).select().eq().in().gt() … 를 표 자료에 걸러 돌려준다 ──
type Row = Record<string, unknown>;
const get = (r: Row, path: string) => path.split(".").reduce<unknown>((o, k) => (o as Row | null)?.[k], r);
function fake(tables: Record<string, Row[]>) {
  return {
    from(table: string) {
      const f: Array<(r: Row) => boolean> = [];
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => { f.push((r) => get(r, c) === v); return q; },
        in: (c: string, v: unknown[]) => { f.push((r) => v.includes(get(r, c))); return q; },
        gt: (c: string, v: string) => { f.push((r) => String(get(r, c)) > v); return q; },
        update: () => q,
        rows: () => (tables[table] ?? []).filter((r) => f.every((fn) => fn(r))),
        maybeSingle: async () => ({ data: q.rows()[0] ?? null }),
        then: (ok: (v: { data: Row[] }) => unknown) => Promise.resolve({ data: q.rows() }).then(ok),
      };
      return q;
    },
  // deno-lint-ignore no-explicit-any
  } as any;
}

const teacher = { teacher_status: "verified" };
const classLink = (o: Partial<Row> = {}) => ({ app_slug: "landgame", content_id: APP_ENTRY_ID, entry_mode: "class", is_active: true, expires_at: null, ...o });
async function sessions(link: Row, extra: Partial<Row> = {}) {
  return [
    { token_hash: await tokenHash(KEY, TOKEN), id: "s1", kind: "class", student_id: null, teacher_id: T, expires_at: soon(), max_expires_at: later(),
      verify_level: null, grade: 3, class_no: 2, link_id: "L1", student: null, teacher, link, ...extra },
    { token_hash: await tokenHash(KEY, TOKEN2), id: "s2", kind: "student", student_id: "st1", teacher_id: T, expires_at: soon(), max_expires_at: later(),
      verify_level: "picture", grade: null, class_no: null, link_id: null, student: { grade: 3, class_no: 2, number: 7, nickname: "파란고래" }, teacher, link: null },
  ];
}

test("학급 세션: 학생을 모르고 학년·반·교사만", async () => {
  const s = await findSession(fake({ student_sessions: await sessions(classLink()) }), KEY, TOKEN);
  assert.ok(s);
  assert.equal(s.kind, "class");
  assert.equal(s.student_id, null);
  assert.equal(s.student, null);
  assert.deepEqual([s.teacher_id, s.grade, s.class_no], [T, 3, 2]);
  assert.equal(classLabel(s), "3학년 2반");
});

test("학생별 입장 세션은 그대로(학생 id·번호·별명, 학년·반은 학생에게서)", async () => {
  const s = await findSession(fake({ student_sessions: await sessions(classLink()) }), KEY, TOKEN2);
  assert.ok(s && s.kind === "student");
  assert.equal(s.student_id, "st1");
  assert.equal(s.student.number, 7);
  assert.deepEqual([s.grade, s.class_no], [3, 2]);
});

test("링크를 끄거나·기간이 끝나거나·학생별로 바꾸면 학급 세션은 끝", async () => {
  for (const [why, link] of [["끔", classLink({ is_active: false })], ["기간 끝", classLink({ expires_at: past() })],
    ["학생별로 바꿈", classLink({ entry_mode: "student" })], ["링크 지움", null]] as const) {
    assert.equal(await findSession(fake({ student_sessions: await sessions(link as Row) }), KEY, TOKEN), null, why);
  }
});

test("세션 만료(20분 유휴·최대 4시간)·교사 정지면 끝", async () => {
  assert.equal(await findSession(fake({ student_sessions: await sessions(classLink(), { expires_at: past() }) }), KEY, TOKEN), null);
  assert.equal(await findSession(fake({ student_sessions: await sessions(classLink(), { max_expires_at: past() }) }), KEY, TOKEN), null);
  assert.equal(await findSession(fake({ student_sessions: await sessions(classLink(), { teacher: { teacher_status: "suspended" } }) }), KEY, TOKEN), null);
  assert.equal(await findSession(fake({ student_sessions: await sessions(classLink()) }), KEY, "x".repeat(43)), null);
});

test("학급 세션은 들어온 링크의 활동에만(앱 링크)", async () => {
  const db = fake({ student_sessions: await sessions(classLink({ content_id: C })) });
  const s = (await findSession(db, KEY, TOKEN)) as StudentSession;
  assert.equal(await contentAllowed(db, s, "landgame", C), true);
  assert.equal(await contentAllowed(db, s, "landgame", C2), false, "같은 앱 다른 활동");
  assert.equal(await contentAllowed(db, s, "clickmoa", C), false, "다른 앱");
  assert.equal(await contentAllowed(db, s, "flow", C), false);
});

test("학급 세션: 앱 전체 링크면 앱 안에서 고른 콘텐츠도(entry)", async () => {
  const db = fake({ student_sessions: await sessions(classLink()) });
  const s = (await findSession(db, KEY, TOKEN)) as StudentSession;
  assert.equal(await contentAllowed(db, s, "landgame", APP_ENTRY_ID), true);
  assert.equal(await contentAllowed(db, s, "landgame", C, { entry: true }), true);
  assert.equal(await contentAllowed(db, s, "landgame", C), false);
});

test("학급 세션: 앱 바구니 링크면 그 바구니의 진행 중인 단계만", async () => {
  const steps = [
    { flow_id: FLOW, teacher_id: T, app_slug: "landgame", content_id: APP_ENTRY_ID, flow: { is_live: true } },
    { flow_id: "other", teacher_id: T, app_slug: "vote", content_id: C, flow: { is_live: true } },
  ];
  const db = fake({ student_sessions: await sessions(classLink({ app_slug: "flow", content_id: FLOW })), lesson_flow_steps: steps });
  const s = (await findSession(db, KEY, TOKEN)) as StudentSession;
  assert.equal(await contentAllowed(db, s, "flow", FLOW), true);
  assert.equal(await contentAllowed(db, s, "landgame", APP_ENTRY_ID), true);
  assert.equal(await contentAllowed(db, s, "vote", C), false, "다른 바구니의 단계");
  steps[0].flow.is_live = false;
  assert.equal(await contentAllowed(db, s, "landgame", APP_ENTRY_ID), false, "수업이 끝남");
});

test("앱이 모두 학급 입장을 허락했는지", async () => {
  const db = fake({ apps: [{ slug: "landgame", class_entry: true }, { slug: "vote", class_entry: true }, { slug: "clickmoa", class_entry: false }] });
  assert.equal(await appsAllowClass(db, ["landgame"]), true);
  assert.equal(await appsAllowClass(db, ["landgame", "vote", "landgame"]), true);
  assert.equal(await appsAllowClass(db, ["landgame", "clickmoa"]), false);
  assert.equal(await appsAllowClass(db, ["landgame", "nope"]), false, "등록 안 된 앱");
  assert.equal(await appsAllowClass(db, []), false);
});
