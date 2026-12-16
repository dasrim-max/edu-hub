// 교사 탈퇴: (1) 저장소에 있는 그 교사의 파일을 모두 삭제하고 (2) 계정을 삭제한다.
//   - 쌤허브 공통 파일(hub-files, 경로 <앱>/<교사 id>/…): hub_files 기록으로 찾아 지운다(removeTeacherFiles)
//   - 앱 자체 버킷(예: moaboard-files, 경로 <교사 id>/…): 버킷마다 <교사 id>/ 폴더를 지운다
// 학생 목록·참여 링크·활동 기록·인증 메일은 DB의 연쇄 삭제(ON DELETE CASCADE)로 함께 지워진다.
// 할 일 콩이(폰 메모함·동기화·연결 기기)는 계정을 지우기 전에 먼저 지운다(연쇄 삭제도 걸려 있음).
// 소속 학교는 profiles 와 함께 지워지고, 그 학교에 남은 선생님이 없으면 학교 별명(school_aliases)도 지운다.
// 파일은 연쇄 삭제에 포함되지 않으므로 여기서 직접 지운다. 파일 삭제에 실패하면 계정은 지우지 않는다(다시 시도 가능).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, json, preflight, requireUser } from "../_shared/common.ts";
import { BUCKET as HUB_BUCKET, removeTeacherFiles } from "../_shared/files.ts";

async function removeFolder(admin: SupabaseClient, bucket: string, prefix: string): Promise<void> {
  for (let round = 0; round < 50; round++) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 100 });
    if (error) throw error;
    if (!data || data.length === 0) return;
    const files: string[] = [];
    for (const item of data) {
      if (item.id === null) await removeFolder(admin, bucket, `${prefix}/${item.name}`); // 하위 폴더
      else files.push(`${prefix}/${item.name}`);
    }
    if (files.length) {
      const { error: rmErr } = await admin.storage.from(bucket).remove(files);
      if (rmErr) throw rmErr;
    }
  }
  throw new Error("folder_not_empty_after_rounds");
}

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return json(req, { error: "unauthorized", message: "로그인이 필요합니다." }, 401);

  let body: { confirm?: unknown };
  try { body = await req.json(); } catch { return json(req, { error: "bad_request" }, 400); }
  if (body?.confirm !== true) return json(req, { error: "confirm_required", message: "탈퇴 확인이 필요합니다." }, 400);

  const { data: profile } = await admin.from("profiles").select("role, school_code").eq("id", user.id).maybeSingle();
  if (profile?.role === "admin") {
    return json(req, { error: "admin_protected", message: "관리자 계정은 화면에서 탈퇴할 수 없습니다." }, 403);
  }

  try {
    await removeTeacherFiles(admin, user.id);                                // 공통 파일(hub-files)
    const { data: buckets, error: bErr } = await admin.storage.listBuckets();
    if (bErr) throw bErr;
    for (const b of buckets ?? []) if (b.id !== HUB_BUCKET) await removeFolder(admin, b.id, user.id); // 앱 버킷의 <teacher_id>/ 폴더
  } catch (e) {
    console.error("storage cleanup failed:", (e as Error).message);
    return json(req, { error: "cleanup_failed", message: "파일 정리에 실패했습니다. 잠시 후 다시 시도해 주세요." }, 500);
  }

  // 할 일 콩이: 잠근 할 일·폰 메모·연결 기기·연결 번호(docs/콩이-동기화-서버.md)
  for (const t of ["kongi_items", "kongi_inbox", "kongi_devices", "kongi_link"]) {
    const { error: kErr } = await admin.from(t).delete().eq("owner", user.id);
    if (kErr && !/does not exist|schema cache/i.test(kErr.message)) {   // 표가 아직 없으면(DB 변경 전) 건너뛴다
      console.error("kongi cleanup failed:", t, kErr.message);
      return json(req, { error: "cleanup_failed", message: "콩이 정보 정리에 실패했습니다. 잠시 후 다시 시도해 주세요." }, 500);
    }
  }
  // 할 일 콩이 그룹(2단계): 내 구성원 줄을 지우면 DB 가 owner 를 넘겨주거나(가장 먼저 들어온 관리자 → 구성원) 빈 그룹을 지운다
  for (const [t, col] of [["kongi_group_members", "user_id"], ["kongi_group_tries", "user_id"]]) {
    const { error: gErr } = await admin.from(t).delete().eq(col, user.id);
    if (gErr && !/does not exist|schema cache/i.test(gErr.message)) {
      console.error("kongi group cleanup failed:", t, gErr.message);
      return json(req, { error: "cleanup_failed", message: "콩이 정보 정리에 실패했습니다. 잠시 후 다시 시도해 주세요." }, 500);
    }
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("delete user failed:", error.message);
    return json(req, { error: "delete_failed", message: "탈퇴 처리에 실패했습니다. 잠시 후 다시 시도해 주세요." }, 500);
  }
  // 소속 학교: 그 학교에 남은 선생님이 없으면 학교 별명도 지운다(처리방침 제3조). 실패해도 탈퇴는 끝난 것
  if (profile?.school_code) {
    try {
      const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("school_code", profile.school_code);
      if (!count) await admin.from("school_aliases").delete().eq("school_code", profile.school_code);
    } catch (e) { console.error("school alias cleanup failed:", (e as Error).message); }
  }
  return json(req, { ok: true });
});
