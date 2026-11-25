// 브라우저가 탭을 강제로 끄는 경우(크롬 "STATUS_BREAKPOINT" 등) 대비.
// 위험한 단계(카메라 켜기·배경 지우기·녹화·합치기)를 시작할 때 "지금 하는 중"을 기록하고, 무사히 지나가면 지운다.
// 다시 열었을 때 기록이 남아 있으면 그 단계에서 꺼진 것이므로, 앱이 그 단계를 피해서(예: 다른 영상 형식) 다시 시작한다.
const RUN = "weathercast:running", BAD = "weathercast:avoid";

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 */ } };

export function begin(step, info = true) { const r = read(RUN, {}); r[step] = info; write(RUN, r); }
export function end(step) { const r = read(RUN, {}); if (step in r) { delete r[step]; write(RUN, r); } }

/** 지난번에 끝나지 못한 단계들(읽고 지운다) */
export function leftovers() {
  const r = read(RUN, {});
  try { localStorage.removeItem(RUN); } catch { /* 무시 */ }
  return r;
}

/** 피해야 할 것: { formats: ["mp4", ...], cutout: true } */
export const avoid = () => read(BAD, { formats: [] });
export function addAvoid(patch) {
  const a = avoid();
  if (patch.format && !a.formats.includes(patch.format)) a.formats.push(patch.format);
  if (patch.cutout) a.cutout = true;
  write(BAD, a);
}
export function clearAvoid() { try { localStorage.removeItem(BAD); } catch { /* 무시 */ } }
/** 배경 지우기는 계속 꺼 두지 않는다(이번 한 번만): 예전에 남긴 기록만 지운다 */
export function clearAvoidCutout() { const a = avoid(); if (a.cutout) { delete a.cutout; write(BAD, a); } }

/** 영상 형식의 묶음 이름: mp4 / vp9 / vp8 / webm */
export const family = (mime) => (/mp4/.test(mime) ? "mp4" : /vp9/.test(mime) ? "vp9" : /vp8/.test(mime) ? "vp8" : "webm");
