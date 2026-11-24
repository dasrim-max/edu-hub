// 실행: node --experimental-strip-types --test supabase/functions/_shared/files.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { checkUpload, DEFAULT_POLICY, extOf, FileError, fitsQuota, isOwnPath, isTeacherPath, issueUpload, makePath, mergePolicy, parsePath, QUOTA_FULL, removeTeacherFiles } from "./files.ts";

const T = "11111111-1111-4111-8111-111111111111", T2 = "22222222-2222-4222-8222-222222222222";
const C = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", C2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const S = "cccccccc-cccc-4ccc-8ccc-cccccccccccc", S2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const F = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const MB = 1024 * 1024;
const code = (fn: () => unknown) => { try { fn(); return "ok"; } catch (e) { return e instanceof FileError ? e.code : "other"; } };

test("기본 정책: 종류별 형식과 크기", () => {
  assert.deepEqual(checkUpload("image", "사진.PNG", 1000), { ext: "png", mime: "image/png" });
  assert.equal(checkUpload("video", "a.mov", 50 * MB).mime, "video/quicktime");
  assert.equal(checkUpload("file", "학습지.hwpx", 1).ext, "hwpx");
  assert.equal(code(() => checkUpload("image", "a.png", 10 * MB + 1)), "too_big");
  assert.equal(code(() => checkUpload("video", "a.mp4", 50 * MB + 1)), "too_big");
  assert.equal(code(() => checkUpload("file", "a.pdf", 20 * MB + 1)), "too_big");
  assert.equal(code(() => checkUpload("image", "a.exe", 10)), "bad_type");
  assert.equal(code(() => checkUpload("image", "a.mp4", 10)), "bad_type");
  assert.equal(code(() => checkUpload("image", "noext", 10)), "bad_type");
  assert.equal(code(() => checkUpload("audio", "a.mp3", 10)), "bad_kind");
  for (const bad of [0, -1, NaN, Infinity, "10", null]) assert.equal(code(() => checkUpload("image", "a.png", bad)), "bad_size", String(bad));
});

test("앱 정책으로 좁히거나 막을 수 있다", () => {
  assert.equal(code(() => checkUpload("image", "a.png", 6 * MB, { image: { max: 5 * MB } })), "too_big");
  assert.equal(code(() => checkUpload("image", "a.gif", 10, { image: { exts: ["png"] } })), "bad_type");
  assert.equal(code(() => checkUpload("video", "a.mp4", 10, { video: false })), "kind_not_allowed");
  assert.deepEqual(mergePolicy().image, DEFAULT_POLICY.image);
  assert.equal(mergePolicy({ video: false }).video, undefined);
});

test("오류 문구는 무엇이 문제인지와 어떻게 하면 되는지를 ~요 로 알려 준다", () => {
  try { checkUpload("image", "a.png", 11 * MB); } catch (e) { assert.match((e as Error).message, /10MB까지.*줄여서 다시 올려 주세요\.$/); }
  assert.match(QUOTA_FULL, /가득 찼어요\..*문의해 주세요\.$/);
});

test("확장자 읽기", () => {
  assert.equal(extOf("A.JPEG"), "jpeg"); assert.equal(extOf("a.tar.gz"), "gz"); assert.equal(extOf("a."), "");
  assert.equal(extOf(".."), ""); assert.equal(extOf(null), ""); assert.equal(extOf("a.toolongext"), "");
});

test("경로 만들기: <앱>/<교사>/<콘텐츠>/<학생 또는 t>/<uuid>.<확장자>", () => {
  assert.equal(makePath("moaboard", T, C, { kind: "teacher" }, "jpg", F), `moaboard/${T}/${C}/t/${F}.jpg`);
  assert.equal(makePath("quiz", T, C, { kind: "student", studentId: S }, "png", F), `quiz/${T}/${C}/${S}/${F}.png`);
  const p = makePath("quiz", T, C, { kind: "teacher" }, "png");
  assert.ok(parsePath(p), p);
  for (const bad of [() => makePath("../x", T, C, { kind: "teacher" }, "png"), () => makePath("quiz", "x", C, { kind: "teacher" }, "png"),
                     () => makePath("quiz", T, C, { kind: "student", studentId: "../t" }, "png"), () => makePath("quiz", T, C, { kind: "teacher" }, "p/g")])
    assert.equal(code(bad), "bad_request");
});

test("경로 검사: 다른 교사·다른 콘텐츠·다른 학생·이상한 경로는 거절", () => {
  const own = { appSlug: "quiz", teacherId: T, contentId: C };
  const tp = `quiz/${T}/${C}/t/${F}.png`, sp = `quiz/${T}/${C}/${S}/${F}.png`;
  assert.equal(isOwnPath(tp, own), true);
  assert.equal(isOwnPath(sp, { ...own, studentId: S }), true);
  assert.equal(isOwnPath(sp, own), false, "교사 파일만 받을 때 학생 파일은 거절");
  assert.equal(isOwnPath(tp, { ...own, studentId: S }), false, "학생이 교사 파일을 끌어다 쓰기 거절");
  assert.equal(isOwnPath(sp, { ...own, studentId: S2 }), false, "다른 학생");
  assert.equal(isOwnPath(`quiz/${T2}/${C}/t/${F}.png`, own), false, "다른 교사");
  assert.equal(isOwnPath(`quiz/${T}/${C2}/t/${F}.png`, own), false, "다른 콘텐츠");
  assert.equal(isOwnPath(`poll/${T}/${C}/t/${F}.png`, own), false, "다른 앱");
  for (const bad of [`quiz/${T}/${C}/t/../${F}.png`, `quiz/${T}/../${T2}/${C}/t/${F}.png`, `../quiz/${T}/${C}/t/${F}.png`,
                     `quiz/${T}/${C}/t/${F}.png/..`, `quiz//${T}/${C}/t/${F}.png`, `/quiz/${T}/${C}/t/${F}.png`, `quiz/${T}/${C}/t/${F}`,
                     `quiz/${T}/${C}/x/${F}.png`, `quiz/${T}/${C}/t/${F}.png?x`, "", null, 5, "a".repeat(400)]) {
    assert.equal(isOwnPath(bad, own), false, String(bad));
    assert.equal(parsePath(bad), null, String(bad));
  }
  assert.equal(isTeacherPath(tp, T), true);
  assert.equal(isTeacherPath(tp, T2), false);
  assert.equal(isTeacherPath(`../${tp}`, T), false);
});

test("한도 계산", () => {
  assert.equal(fitsQuota(0, 2 * 1024 * MB, 10 * MB), true);
  assert.equal(fitsQuota(MB - 10, MB, 10), true, "딱 한도까지는 괜찮음");
  assert.equal(fitsQuota(MB - 10, MB, 11), false);
  assert.equal(fitsQuota(0, 0, 1), false);
});

/* issueUpload: 가짜 DB·저장소로 순서 확인 */
function fakeAdmin({ used = 0, quota = 100 * MB, failUrl = false } = {}) {
  const log: unknown[] = [];
  const admin = {
    log,
    rpc: async (name: string, args: unknown) => { log.push(["rpc", name, args]); return { data: { used, quota }, error: null }; },
    from: (t: string) => ({
      insert: async (row: unknown) => { log.push(["insert", t, row]); return { error: null }; },
      delete: () => ({ eq: async (k: string, v: string) => { log.push(["delete", t, k, v]); return { error: null }; } }),
    }),
    storage: { from: (b: string) => ({ createSignedUploadUrl: async (p: string) => { log.push(["sign", b, p]); return failUrl ? { data: null, error: { message: "x" } } : { data: { signedUrl: `https://u/${p}?token=1` }, error: null }; } }) },
  };
  return admin;
}

test("issueUpload: 검사 → 기록 → 올리기 주소", async () => {
  const admin = fakeAdmin();
  const r = await issueUpload({ admin, teacherId: T, appSlug: "quiz", contentId: C, owner: { kind: "student", studentId: S }, kind: "image", name: "a.jpg", size: 2 * MB });
  assert.ok(isOwnPath(r.path, { appSlug: "quiz", teacherId: T, contentId: C, studentId: S }));
  assert.equal(r.upload_url, `https://u/${r.path}?token=1`);
  const ins = admin.log.find((l) => (l as unknown[])[0] === "insert") as unknown[];
  assert.deepEqual({ ...(ins[2] as object), path: "-" }, { teacher_id: T, app_slug: "quiz", content_id: C, owner_kind: "student", student_id: S, path: "-", store: "supabase", kind: "image", mime: "image/jpeg", size: 2 * MB });
  assert.deepEqual((admin.log.find((l) => (l as unknown[])[0] === "sign") as unknown[])[1], "hub-files");
});

test("issueUpload: 한도를 넘으면 안내 문구, 기록하지 않음", async () => {
  const admin = fakeAdmin({ used: MB - 100, quota: MB });
  await assert.rejects(issueUpload({ admin, teacherId: T, appSlug: "quiz", contentId: C, owner: { kind: "teacher" }, kind: "image", name: "a.png", size: 200 }),
    (e: unknown) => e instanceof FileError && e.code === "quota_full" && e.message === QUOTA_FULL && e.status === 413);
  assert.equal(admin.log.some((l) => (l as unknown[])[0] === "insert"), false);
});

test("issueUpload: 올리기 주소를 못 받으면 기록을 지운다", async () => {
  const admin = fakeAdmin({ failUrl: true });
  await assert.rejects(issueUpload({ admin, teacherId: T, appSlug: "quiz", contentId: C, owner: { kind: "teacher" }, kind: "file", name: "a.pdf", size: 10 }),
    (e: unknown) => e instanceof FileError && e.code === "server_error");
  assert.equal(admin.log.some((l) => (l as unknown[])[0] === "delete"), true);
});

test("issueUpload: 형식이 틀리면 DB 에 묻기 전에 거절", async () => {
  const admin = fakeAdmin();
  await assert.rejects(issueUpload({ admin, teacherId: T, appSlug: "quiz", contentId: C, owner: { kind: "teacher" }, kind: "image", name: "a.exe", size: 10 }),
    (e: unknown) => e instanceof FileError && e.code === "bad_type");
  await assert.rejects(issueUpload({ admin, teacherId: "x", appSlug: "quiz", contentId: C, owner: { kind: "teacher" }, kind: "image", name: "a.png", size: 10 }),
    (e: unknown) => e instanceof FileError && e.code === "bad_request");
  assert.equal(admin.log.length, 0);
});

/* removeTeacherFiles: 탈퇴 때 그 교사 파일을 200개씩 저장소와 기록에서 모두 지운다 */
function fakeStore(rows: { path: string; teacher_id: string; store: string }[]) {
  const removed: string[] = [];
  const admin = {
    removed, rows,
    from: () => ({
      select: () => ({
        eq: (_k: string, v: string) => ({ limit: async (n: number) => ({ data: rows.filter((r) => r.teacher_id === v).slice(0, n).map((r) => ({ path: r.path })), error: null }) }),
        in: async (_k: string, list: string[]) => ({ data: rows.filter((r) => list.includes(r.path)), error: null }),
      }),
      delete: () => ({ in: async (_k: string, list: string[]) => { for (const p of list) rows.splice(rows.findIndex((r) => r.path === p), 1); return { error: null }; } }),
    }),
    storage: { from: () => ({ remove: async (list: string[]) => { removed.push(...list); return { error: null }; } }) },
  };
  return admin;
}
test("removeTeacherFiles: 그 교사 파일만 모두 지운다(200개씩 여러 번)", async () => {
  const mk = (t: string, i: number) => ({ path: makePath("quiz", t, C, { kind: "teacher" }, "jpg"), teacher_id: t, store: "supabase", i });
  const rows = [...Array.from({ length: 450 }, (_, i) => mk(T, i)), ...Array.from({ length: 3 }, (_, i) => mk(T2, i))];
  const admin = fakeStore(rows);
  assert.equal(await removeTeacherFiles(admin, T), 450);
  assert.equal(admin.removed.length, 450);
  assert.equal(admin.rows.length, 3, "다른 교사 파일은 남음");
  assert.ok(admin.rows.every((r) => r.teacher_id === T2));
  assert.equal(await removeTeacherFiles(admin, T), 0, "다시 불러도 괜찮음");
});
test("removeTeacherFiles: 지울 수 없는 기록이 있으면 멈추고 알린다(무한 반복 방지)", async () => {
  const admin = fakeStore([{ path: "bad/path.jpg", teacher_id: T, store: "supabase" }]);
  await assert.rejects(removeTeacherFiles(admin, T), /hub_files_not_removed/);
  await assert.rejects(removeTeacherFiles(admin, "x"), /bad_teacher/);
});
