// 최근 활동 요약 기록: 앱이 활동(보드·문제·설문 등)을 만들거나 열 때 한 줄을 남기면 포털이 "내가 만든 활동"에 보여 준다.
// 클라이언트는 activity_index에서 title·url·last_used_at 만 수정할 수 있으므로(컬럼 권한), 먼저 수정하고 없으면 추가한다.
import { validateActivity } from "./util.js";

export async function recordActivity(hub, { appSlug, contentId, title, url }) {
  const bad = validateActivity({ appSlug, contentId, title, url });
  if (bad) return { ok: false, error: new Error(bad) };
  const patch = { title: String(title).trim(), url, last_used_at: new Date().toISOString() };
  const sel = () => hub.sb.from("activity_index").update(patch).eq("app_slug", appSlug).eq("content_id", contentId).select("id");

  let { data, error } = await sel();
  if (error) return { ok: false, error };
  if (data?.length) return { ok: true };

  const ins = await hub.sb.from("activity_index").insert({ teacher_id: hub.user.id, app_slug: appSlug, content_id: contentId, ...patch });
  if (!ins.error) return { ok: true };
  if (ins.error.code === "23505") {            // 동시에 다른 탭이 먼저 만든 경우: 한 번 더 수정
    ({ data, error } = await sel());
    if (!error && data?.length) return { ok: true };
  }
  return { ok: false, error: ins.error };
}
