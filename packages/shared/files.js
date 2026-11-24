// 쌤허브 공통 파일(화면). 사이트 주소 /shared/files.js. 설계: docs/파일-저장-설계.md
//
//   import { uploadAsTeacher, fileUrls, removeMyFiles, checkFile, myFileUsage } from "/shared/files.js";
//   const up = await uploadAsTeacher(hub, { appSlug: "quiz", contentId, file });   // { path, name, size, previewUrl }
//   배경 사진처럼 크게 보여 줄 곳: uploadAsTeacher(hub, { …, shrink: { max: 1920 } })
//   // up.path 를 앱의 글에 저장. 다시 볼 때는 const urls = await fileUrls(hub, [path]);  urls.get(path)
//
// 학생 화면: 앱의 학생 함수가 "올릴 주소 받기"를 맡는다(서버에서 issueUpload).
//   const up = await uploadWith((meta) => studentCall("quiz-student", { action: "upload_url", content_id, ...meta }), file);
//
// 올리는 방식은 Supabase 서명 업로드 주소 기준이다. R2 로 바뀌면 putToUploadUrl() 안만 바꾼다.
import { callHubFiles } from "./session.js";
import { canShrink, checkFile, fitSize, jpgName, kindOf } from "./file-rules.js";

export { checkFile, kindOf, formatBytes, formatUsage, usagePercent, DEFAULT_POLICY } from "./file-rules.js";

/** 사진 줄이기: png·jpeg·webp 는 긴 쪽 max px 의 JPG 로. gif·줄일 수 없는 것·더 커지는 경우는 원본.
 *  배경 사진처럼 크게 보여 줄 곳은 { max: 1920 } */
export async function shrinkImage(file, { max = 1600, quality = 0.8 } = {}) {
  if (!canShrink(file) || typeof createImageBitmap !== "function") return file;
  try {
    const bmp = await createImageBitmap(file);
    const { w, h } = fitSize(bmp.width, bmp.height, max);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);   // 투명한 부분은 흰색으로(JPG 는 투명을 못 담음)
    g.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", quality));
    if (!blob || blob.type !== "image/jpeg" || blob.size >= file.size) return file;
    return new File([blob], jpgName(file.name), { type: "image/jpeg", lastModified: Date.now() });
  } catch {
    return file;
  }
}

/** 서명 업로드 주소로 올린다(Supabase: FormData + x-upsert:false) */
async function putToUploadUrl(url, file) {
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", file);
  let res;
  try { res = await fetch(url, { method: "PUT", body, headers: { "x-upsert": "false" } }); }
  catch { throw new Error("올리지 못했어요. 인터넷 연결을 확인하고 다시 올려 주세요."); }
  if (!res.ok) throw new Error("올리지 못했어요. 잠시 후 다시 올려 주세요.");
}

async function prepare(file, kind, policy, shrink) {
  const k = kind || kindOf(file);
  const f = k === "image" && shrink !== false ? await shrinkImage(file, shrink || undefined) : file;
  const bad = checkFile(f, k, policy);
  if (bad) throw new Error(bad);
  return { f, k };
}

/** 학생·앱용: getUploadUrl({ kind, name, size }) 이 { path, upload_url } (또는 { error, message })을 돌려주면 그 주소로 올린다.
 *  shrink: 사진 줄이기 설정. 생략하면 { max: 1600 }, 배경 사진은 { max: 1920 }, false 면 줄이지 않음 */
export async function uploadWith(getUploadUrl, file, kind, policy, shrink) {
  const { f, k } = await prepare(file, kind, policy, shrink);
  const r = await getUploadUrl({ kind: k, name: f.name, size: f.size });
  const d = r?.data ?? r;   // studentCall 처럼 { status, data } 로 돌려줘도 된다
  if (!d?.upload_url || !d?.path) throw new Error(d?.message || "지금은 올릴 수 없어요. 잠시 후 다시 시도해 주세요.");
  await putToUploadUrl(d.upload_url, f);
  return { path: d.path, name: f.name, size: f.size, kind: k, previewUrl: URL.createObjectURL(f) };
}

/** 교사 화면: 줄이기 → 올리기 주소 받기(hub-files) → 올리기. 실패하면 안내 문구를 담은 Error */
export function uploadAsTeacher(hub, { appSlug, contentId, file, kind, policy, shrink }) {
  return uploadWith(async (meta) => (await callHubFiles({ action: "upload_url", app_slug: appSlug, content_id: contentId, ...meta })).data, file, kind, policy, shrink);
}

/** 교사 화면 보기 주소(1시간짜리를 50분 동안 다시 씀). Map: 경로 → 주소. 못 받은 경로는 빠진다 */
const urlCache = new Map();
const KEEP_MS = 50 * 60 * 1000;
export async function fileUrls(hub, paths) {
  const now = Date.now(), out = new Map(), need = [];
  for (const p of new Set(paths || [])) {
    const c = urlCache.get(p);
    if (c && now - c.at < KEEP_MS) out.set(p, c.url); else need.push(p);
  }
  for (let i = 0; i < need.length; i += 200) {
    const r = await callHubFiles({ action: "urls", paths: need.slice(i, i + 200) });
    if (r.status !== 200) throw new Error(r.data?.message || "사진을 불러오지 못했어요. 새로고침해 주세요.");
    for (const [p, url] of Object.entries(r.data.urls || {})) { urlCache.set(p, { url, at: now }); out.set(p, url); }
  }
  return out;
}

/** 교사 화면: 내 파일 지우기(콘텐츠를 지울 때 함께 부른다). 지운 개수 */
export async function removeMyFiles(hub, paths) {
  if (!paths?.length) return 0;
  const r = await callHubFiles({ action: "remove", paths });
  if (r.status !== 200) throw new Error(r.data?.message || "파일을 지우지 못했어요. 잠시 후 다시 시도해 주세요.");
  for (const p of paths) urlCache.delete(p);
  return r.data.removed;
}

/** 내 파일 사용량 { apps: [{ app_slug, bytes, files }], total, quota } */
export async function myFileUsage(hub) {
  const { data, error } = await hub.sb.rpc("hub_file_usage");
  if (error || !data) throw new Error("파일 사용량을 불러오지 못했어요. 새로고침해 주세요.");
  return { apps: data.apps || [], total: Number(data.total) || 0, quota: Number(data.quota) || 0 };
}
