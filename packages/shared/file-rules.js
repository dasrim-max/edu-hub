// 쌤허브 공통 파일: 화면 요소 없이 쓸 수 있는 규칙(Node 로 시험: node --test packages/shared/file-rules.test.mjs).
// 정책 기본값은 서버(supabase/functions/_shared/files.ts DEFAULT_POLICY)와 같게 둔다. 바꿀 때는 두 곳을 함께 바꾼다.
// 서버가 마지막에 다시 검사하므로, 여기서는 올리기 전에 빨리 알려 주는 용도다.

const MB = 1024 * 1024;
export const DEFAULT_POLICY = {
  image: { exts: ["png", "jpg", "jpeg", "gif", "webp"], max: 10 * MB },
  video: { exts: ["mp4", "webm", "mov", "m4v"], max: 50 * MB },
  file: { exts: ["pdf", "hwp", "hwpx", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "zip"], max: 20 * MB },
};
const KIND_NAME = { image: "사진", video: "영상", file: "파일" };

/** 기본 정책에 앱 정책을 덮어쓴다. { video: false } 처럼 쓰면 그 종류는 받지 않는다 */
export function mergePolicy(over) {
  const out = {};
  for (const k of Object.keys(DEFAULT_POLICY)) {
    const o = over?.[k];
    if (o === false) continue;
    out[k] = { exts: o?.exts ?? DEFAULT_POLICY[k].exts, max: o?.max ?? DEFAULT_POLICY[k].max };
  }
  return out;
}

export function extOf(name) {
  if (typeof name !== "string") return "";
  const m = name.trim().toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  return m ? m[1] : "";
}

/** 파일 종류 짐작: 이름·형식으로 image / video / file */
export function kindOf(file) {
  const t = String(file?.type || ""), ext = extOf(file?.name);
  if (t.startsWith("image/") || DEFAULT_POLICY.image.exts.includes(ext)) return "image";
  if (t.startsWith("video/") || DEFAULT_POLICY.video.exts.includes(ext)) return "video";
  return "file";
}

/** 올려도 되는지. 괜찮으면 null, 아니면 화면에 보여 줄 안내 문구 */
export function checkFile(file, kind, policy) {
  const p = mergePolicy(policy)[kind];
  if (!KIND_NAME[kind]) return "올릴 수 없는 종류예요. 사진·영상·파일 중 하나로 올려 주세요.";
  if (!p) return `이 활동에는 ${KIND_NAME[kind]}을 올릴 수 없어요.`;
  const ext = extOf(file?.name);
  if (!ext || !p.exts.includes(ext)) return `${KIND_NAME[kind]}은 ${p.exts.join("·")} 형식만 올릴 수 있어요. 다른 형식으로 바꿔 올려 주세요.`;
  if (!(file?.size > 0)) return "빈 파일은 올릴 수 없어요. 파일을 다시 골라 주세요.";
  if (file.size > p.max) return `${KIND_NAME[kind]}은 ${Math.round(p.max / MB)}MB까지 올릴 수 있어요. 크기를 줄여서 다시 올려 주세요.`;
  return null;
}

/** 줄일 그림인지: png·jpeg·webp 만(gif 는 움직임이 사라지므로 그대로) */
export const canShrink = (file) => /^image\/(png|jpeg|webp)$/.test(String(file?.type || ""));

/** 긴 쪽을 max 에 맞춘 크기(이미 작으면 그대로) */
export function fitSize(w, h, max) {
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** 이름의 확장자를 jpg 로 */
export const jpgName = (name) => `${String(name || "사진").replace(/\.[^./\\]{1,5}$/, "") || "사진"}.jpg`;

/** 사람이 읽는 크기: 0.4GB, 12MB, 800KB */
export function formatBytes(n) {
  const v = Number(n) || 0;
  if (v >= 1024 * MB) return `${trim(v / (1024 * MB))}GB`;
  if (v >= MB) return `${trim(v / MB)}MB`;
  if (v >= 1024) return `${Math.round(v / 1024)}KB`;
  return `${v}B`;
}
/** 사용량 글자: 한도가 GB 이면 같은 단위로 "0.4GB / 2GB"(아주 적으면 MB: "35MB / 2GB", 없으면 "0MB / 2GB") */
export function formatUsage(used, quota) {
  const G = 1024 * MB, u = Number(used) || 0, q = Number(quota) || 0;
  const left = u === 0 ? "0MB" : q >= G && u >= 0.1 * G ? `${trim(u / G)}GB` : formatBytes(u);
  return `${left} / ${formatBytes(q)}`;
}
const trim = (x) => (x >= 10 ? String(Math.round(x)) : String(Math.round(x * 10) / 10));

/** 사용량 비율(0~100, 정수). 한도가 0 이면 100 */
export const usagePercent = (used, quota) => (quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 100);
