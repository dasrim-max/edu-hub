// 쌤허브 공통 파일 모듈(서버). 설계: docs/파일-저장-설계.md
//
// 원칙
//  - 올리기·보기 모두 서버가 만든 임시 주소로만 한다(교사도 저장소에 직접 올리지 않음) → R2 presigned URL 과 같은 방식
//  - 저장소 운전기(driver)를 나눈다: supabase(지금), r2(자리만). 파일마다 hub_files.store 에 어디 있는지 적는다
//  - 학생 사진·영상은 비공개. 보기 주소는 1시간
//  - 앱은 정책(허용 종류·크기)과 "이 콘텐츠에 올릴 자격" 판단만 하고, 나머지는 이 모듈이 한다
//
// 경로: <앱 slug>/<교사 id>/<콘텐츠 id>/<학생 id 또는 t>/<무작위 uuid>.<확장자>
//
// ── 앱의 학생 함수에서 쓰는 법(예: supabase/functions/quiz-student/index.ts) ──────────────
//   import { studentRequest } from "../_shared/student-app.ts";
//   import { FileError, issueUpload, isOwnPath, signedUrls } from "../_shared/files.ts";
//   import { json } from "../_shared/common.ts";
//
//   const r = await studentRequest(req, "quiz");          // 학생 세션 + 이 활동 참여 자격 확인
//   if ("res" in r) return r.res;
//   const { admin, s, b, content_id } = r;
//   if (b.action === "upload_url") {
//     try {
//       const up = await issueUpload({ admin, teacherId: s.teacher_id, appSlug: "quiz", contentId: content_id,
//         owner: { kind: "student", studentId: s.student_id }, kind: b.kind, name: b.name, size: b.size,
//         policy: { image: { max: 5 * 1024 * 1024 } } });   // 앱이 정책을 좁힐 수 있다(생략하면 기본값)
//       return json(req, up);                               // { path, upload_url } → 화면은 uploadWith() 로 올린다
//     } catch (e) { if (e instanceof FileError) return json(req, e.body(), e.status); throw e; }
//   }
//   // 글을 저장할 때: 붙인 파일 경로가 이 학생·이 활동 것인지 확인
//   if (!isOwnPath(b.path, { appSlug: "quiz", teacherId: s.teacher_id, contentId: content_id, studentId: s.student_id })) …
//   // 보기 주소: const urls = await signedUrls(admin, paths);  (Map: 경로 → 1시간 주소)
// ─────────────────────────────────────────────────────────────────────────────────────

/** 저장소에 접근하는 데 필요한 것만 적은 Supabase 클라이언트 모양(시험에서 가짜로 바꿀 수 있게) */
// deno-lint-ignore no-explicit-any
type Admin = any;

export type Kind = "image" | "video" | "file";
export type KindPolicy = { exts: string[]; max: number };
export type Policy = Record<Kind, KindPolicy>;
export type PolicyOverride = Partial<Record<Kind, Partial<KindPolicy> | false>>;   // false: 이 종류는 받지 않음
export type Owner = { kind: "teacher" } | { kind: "student"; studentId: string };
export type StoreName = "supabase" | "r2";

const MB = 1024 * 1024;
export const BUCKET = "hub-files";
export const DEFAULT_POLICY: Policy = {
  image: { exts: ["png", "jpg", "jpeg", "gif", "webp"], max: 10 * MB },
  video: { exts: ["mp4", "webm", "mov", "m4v"], max: 50 * MB },
  file: { exts: ["pdf", "hwp", "hwpx", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "zip"], max: 20 * MB },
};
const MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", m4v: "video/x-m4v",
  pdf: "application/pdf", hwp: "application/x-hwp", hwpx: "application/hwp+zip",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain", zip: "application/zip",
};
const KIND_NAME: Record<Kind, string> = { image: "사진", video: "영상", file: "파일" };
export const QUOTA_FULL = "파일 저장 공간이 가득 찼어요. 오래된 활동의 파일을 지우거나 관리자에게 문의해 주세요.";

/** 화면에 그대로 보여 줄 문구(message)를 가진 오류. 서버 함수는 e.body(), e.status 로 응답한다 */
export class FileError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) { super(message); this.code = code; this.status = status; }
  body() { return { error: this.code, message: this.message }; }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const isSlug = (v: unknown): v is string => typeof v === "string" && SLUG.test(v);
const mbText = (n: number) => `${Math.round(n / MB)}MB`;

/** 기본 정책에 앱 정책을 덮어쓴다 */
export function mergePolicy(over?: PolicyOverride): Partial<Policy> {
  const out: Partial<Policy> = {};
  for (const k of Object.keys(DEFAULT_POLICY) as Kind[]) {
    const o = over?.[k];
    if (o === false) continue;
    out[k] = { exts: o?.exts ?? DEFAULT_POLICY[k].exts, max: o?.max ?? DEFAULT_POLICY[k].max };
  }
  return out;
}

/** 파일 이름에서 확장자(소문자). 없거나 이상하면 "" */
export function extOf(name: unknown): string {
  if (typeof name !== "string") return "";
  const m = name.trim().toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  return m ? m[1] : "";
}

/** 종류·확장자·크기 검사. 통과하면 { ext, mime } */
export function checkUpload(kind: unknown, name: unknown, size: unknown, over?: PolicyOverride): { ext: string; mime: string } {
  const policy = mergePolicy(over);
  if (kind !== "image" && kind !== "video" && kind !== "file") throw new FileError("bad_kind", "올릴 수 없는 종류예요. 사진·영상·파일 중 하나로 올려 주세요.");
  const p = policy[kind];
  if (!p) throw new FileError("kind_not_allowed", `이 활동에는 ${KIND_NAME[kind]}을 올릴 수 없어요.`);
  const ext = extOf(name);
  if (!ext || !p.exts.includes(ext)) {
    throw new FileError("bad_type", `${KIND_NAME[kind]}은 ${p.exts.join("·")} 형식만 올릴 수 있어요. 다른 형식으로 바꿔 올려 주세요.`);
  }
  if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) throw new FileError("bad_size", "빈 파일은 올릴 수 없어요. 파일을 다시 골라 주세요.");
  if (size > p.max) throw new FileError("too_big", `${KIND_NAME[kind]}은 ${mbText(p.max)}까지 올릴 수 있어요. 크기를 줄여서 다시 올려 주세요.`);
  return { ext, mime: MIME[ext] ?? "application/octet-stream" };
}

/** 한도 검사: 지금 사용량 + 새 파일이 한도를 넘으면 false */
export const fitsQuota = (used: number, quota: number, size: number) => used + size <= quota;

/** 경로 만들기 */
export function makePath(appSlug: string, teacherId: string, contentId: string, owner: Owner, ext: string, id = crypto.randomUUID()): string {
  if (!isSlug(appSlug) || !isUuid(teacherId) || !isUuid(contentId) || !isUuid(id) || !/^[a-z0-9]{1,5}$/.test(ext)) throw new FileError("bad_request", "요청이 올바르지 않아요.");
  const who = owner.kind === "teacher" ? "t" : owner.studentId;
  if (owner.kind === "student" && !isUuid(who)) throw new FileError("bad_request", "요청이 올바르지 않아요.");
  return `${appSlug}/${teacherId}/${contentId}/${who}/${id}.${ext}`.toLowerCase();
}

const PATH = /^([a-z0-9][a-z0-9-]{0,39})\/([0-9a-f-]{36})\/([0-9a-f-]{36})\/(t|[0-9a-f-]{36})\/([0-9a-f-]{36})\.([a-z0-9]{1,5})$/;
/** 경로를 칸으로 나눈다. 규칙에 맞지 않으면(../ 등) null */
export function parsePath(path: unknown): { appSlug: string; teacherId: string; contentId: string; owner: string; ext: string } | null {
  if (typeof path !== "string" || path.length > 300) return null;
  const m = path.match(PATH);
  if (!m || ![m[2], m[3], m[5]].every(isUuid) || (m[4] !== "t" && !isUuid(m[4]))) return null;
  return { appSlug: m[1], teacherId: m[2], contentId: m[3], owner: m[4], ext: m[6] };
}

/** 앱이 글을 저장할 때: 붙인 경로가 이 앱·이 교사·이 콘텐츠(·이 학생) 것인지. studentId 를 주지 않으면 교사 파일(t)만 */
export function isOwnPath(path: unknown, o: { appSlug: string; teacherId: string; contentId: string; studentId?: string }): boolean {
  const p = parsePath(path);
  if (!p) return false;
  const same = (a: string, b: string) => a.toLowerCase() === String(b).toLowerCase();
  return p.appSlug === o.appSlug && same(p.teacherId, o.teacherId) && same(p.contentId, o.contentId)
    && (o.studentId ? same(p.owner, o.studentId) : p.owner === "t");
}

/** 이 교사 폴더(<앱>/<교사 id>/…)의 경로인지 */
export const isTeacherPath = (path: unknown, teacherId: string) => {
  const p = parsePath(path);
  return !!p && p.teacherId === String(teacherId).toLowerCase();
};

/* ───── 저장소 운전기 ───── */
export interface StoreDriver {
  name: StoreName;
  /** 한 번만 쓸 수 있는 올리기 주소 */
  createUploadUrl(path: string): Promise<string>;
  /** 경로 → 보기 주소(seconds 동안) */
  createSignedUrls(paths: string[], seconds: number): Promise<Map<string, string>>;
  remove(paths: string[]): Promise<void>;
}

export function supabaseDriver(admin: Admin): StoreDriver {
  const b = () => admin.storage.from(BUCKET);
  return {
    name: "supabase",
    async createUploadUrl(path) {
      const { data, error } = await b().createSignedUploadUrl(path);
      if (error || !data?.signedUrl) throw new Error(`upload_url: ${error?.message ?? "no url"}`);
      return data.signedUrl;
    },
    async createSignedUrls(paths, seconds) {
      const out = new Map<string, string>();
      if (!paths.length) return out;
      const { data, error } = await b().createSignedUrls(paths, seconds);
      if (error) throw new Error(`signed_urls: ${error.message}`);
      for (const d of data ?? []) if (d.path && d.signedUrl && !d.error) out.set(d.path, d.signedUrl);
      return out;
    },
    async remove(paths) {
      if (!paths.length) return;
      const { error } = await b().remove(paths);
      if (error) throw new Error(`remove: ${error.message}`);
    },
  };
}

/** Cloudflare R2(전송 무료). 아직 만들지 않았다.
 *  TODO(R2 이전): 비밀 값 R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET 으로
 *  S3 호환 주소 https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com/<R2_BUCKET>/<path> 에 SigV4 presign(예: aws4fetch).
 *  createUploadUrl = PUT presign(짧게), createSignedUrls = GET presign(seconds), remove = DELETE(또는 DeleteObjects). */
export const R2_SECRETS = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;
export function r2Driver(): StoreDriver {
  const notReady = () => Promise.reject(new Error("r2_not_ready"));
  return { name: "r2", createUploadUrl: notReady, createSignedUrls: notReady, remove: notReady };
}

/** 새 파일을 둘 저장소. 비밀 값 HUB_FILES_STORE=r2 로 바꾸면 새 파일부터 R2(지금은 supabase 만) */
function currentStore(): StoreName {
  // deno-lint-ignore no-explicit-any
  const v = (globalThis as any).Deno?.env?.get?.("HUB_FILES_STORE");
  return v === "r2" ? "r2" : "supabase";
}
export const driverFor = (admin: Admin, store: StoreName): StoreDriver => store === "r2" ? r2Driver() : supabaseDriver(admin);

/* ───── 공통 함수 ───── */

/** 올리기 주소 주기: 검사(종류·크기·한도) → 경로 → hub_files 기록 → 올리기 주소 */
export async function issueUpload(o: {
  admin: Admin; teacherId: string; appSlug: string; contentId: string; owner: Owner;
  kind: unknown; name: unknown; size: unknown; policy?: PolicyOverride;
}): Promise<{ path: string; upload_url: string }> {
  if (!isSlug(o.appSlug) || !isUuid(o.teacherId) || !isUuid(o.contentId)) throw new FileError("bad_request", "요청이 올바르지 않아요.");
  const { ext, mime } = checkUpload(o.kind, o.name, o.size, o.policy);
  const size = o.size as number;

  const { data: q, error: qErr } = await o.admin.rpc("hub_file_quota_state", { p_teacher: o.teacherId });
  if (qErr || !q || q.quota == null) throw new FileError("server_error", "지금은 올릴 수 없어요. 잠시 후 다시 시도해 주세요.", 500);
  if (!fitsQuota(Number(q.used), Number(q.quota), size)) throw new FileError("quota_full", QUOTA_FULL, 413);

  const store = currentStore();
  const path = makePath(o.appSlug, o.teacherId, o.contentId, o.owner, ext);
  const { error: insErr } = await o.admin.from("hub_files").insert({
    teacher_id: o.teacherId, app_slug: o.appSlug, content_id: o.contentId, owner_kind: o.owner.kind,
    student_id: o.owner.kind === "student" ? o.owner.studentId : null, path, store, kind: o.kind, mime, size,
  });
  if (insErr) { console.error("hub_files insert:", insErr.message); throw new FileError("server_error", "지금은 올릴 수 없어요. 잠시 후 다시 시도해 주세요.", 500); }
  try {
    return { path, upload_url: await driverFor(o.admin, store).createUploadUrl(path) };
  } catch (e) {
    console.error("upload url:", (e as Error).message);
    await o.admin.from("hub_files").delete().eq("path", path);
    throw new FileError("server_error", "지금은 올릴 수 없어요. 잠시 후 다시 시도해 주세요.", 500);
  }
}

/** hub_files 에서 경로별 저장소를 읽어 저장소별로 묶는다(기록에 없는 경로는 뺀다) */
async function byStore(admin: Admin, paths: string[]): Promise<Map<StoreName, string[]>> {
  const out = new Map<StoreName, string[]>();
  const list = [...new Set(paths.filter((p) => parsePath(p)))].slice(0, 200);
  if (!list.length) return out;
  const { data, error } = await admin.from("hub_files").select("path,store").in("path", list);
  if (error) throw new Error(`hub_files select: ${error.message}`);
  for (const r of data ?? []) {
    const s = (r.store === "r2" ? "r2" : "supabase") as StoreName;
    out.set(s, [...(out.get(s) ?? []), r.path]);
  }
  return out;
}

/** 보기 주소(기본 1시간). 기록에 없는 경로는 빠진다 */
export async function signedUrls(admin: Admin, paths: string[], seconds = 3600): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const [store, list] of await byStore(admin, paths)) {
    for (const [p, u] of await driverFor(admin, store).createSignedUrls(list, seconds)) out.set(p, u);
  }
  return out;
}

/** 교사 탈퇴: 그 교사의 공통 파일을 저장소와 hub_files 에서 모두 지운다(계정을 지우기 전에 부른다).
 *  hub_files 는 계정 삭제 때 연쇄로 지워지지만 저장소 파일은 남으므로 여기서 먼저 지운다. 지운 개수 */
export async function removeTeacherFiles(admin: Admin, teacherId: string): Promise<number> {
  if (!isUuid(teacherId)) throw new Error("bad_teacher");
  let total = 0;
  for (let round = 0; round < 500; round++) {
    const { data, error } = await admin.from("hub_files").select("path").eq("teacher_id", teacherId).limit(200);
    if (error) throw new Error(`hub_files select: ${error.message}`);
    if (!data?.length) return total;
    const n = await removeFiles(admin, data.map((r: { path: string }) => r.path));
    if (!n) throw new Error("hub_files_not_removed");   // 경로 규칙에 맞지 않는 기록 등: 무한 반복 방지
    total += n;
  }
  throw new Error("hub_files_not_empty_after_rounds");
}

/** 저장소에서 지우고 hub_files 행도 지운다. 지운 경로 수를 돌려준다 */
export async function removeFiles(admin: Admin, paths: string[]): Promise<number> {
  let n = 0;
  for (const [store, list] of await byStore(admin, paths)) {
    await driverFor(admin, store).remove(list);
    const { error } = await admin.from("hub_files").delete().in("path", list);
    if (error) throw new Error(`hub_files delete: ${error.message}`);
    n += list.length;
  }
  return n;
}
