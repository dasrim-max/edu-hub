// 쌤허브 공통 파일(교사용): 올리기 주소, 보기 주소, 지우기, 사용량. 설계: docs/파일-저장-설계.md
//   로그인한 인증 교사만. 교사는 자기 폴더(<앱>/<자기 id>/…)에만 올리고 볼 수 있다.
//   콘텐츠 주인 확인은 하지 않는다: 그 경로를 콘텐츠에 붙일 때 앱의 DB 제약이 콘텐츠 id 를 확인한다(모아보드 방식).
//   action: upload_url { app_slug, content_id, kind, name, size } · urls { paths[] } · remove { paths[] } · usage
import { adminClient, json, preflight, requireUser } from "../_shared/common.ts";
import { FileError, isTeacherPath, issueUpload, removeFiles, signedUrls } from "../_shared/files.ts";

const MAX_PATHS = 200;

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return json(req, { error: "unauthorized", message: "로그인이 필요해요. 다시 로그인해 주세요." }, 401);
  const { data: profile } = await admin.from("profiles").select("teacher_status").eq("id", user.id).maybeSingle();
  if (profile?.teacher_status !== "verified") return json(req, { error: "not_verified", message: "교사 인증을 마친 계정만 파일을 쓸 수 있어요." }, 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(req, { error: "bad_request", message: "요청이 올바르지 않아요." }, 400); }
  const paths = (): string[] | null => Array.isArray(b?.paths) && b.paths.length <= MAX_PATHS && b.paths.every((p) => typeof p === "string")
    ? (b.paths as string[]).filter((p) => isTeacherPath(p, user.id)) : null;

  try {
    switch (b?.action) {
      case "upload_url":
        return json(req, await issueUpload({
          admin, teacherId: user.id, appSlug: String(b.app_slug ?? ""), contentId: String(b.content_id ?? ""),
          owner: { kind: "teacher" }, kind: b.kind, name: b.name, size: b.size,
        }));
      case "urls": {
        const list = paths();
        if (!list) return json(req, { error: "bad_request", message: "요청이 올바르지 않아요." }, 400);
        return json(req, { urls: Object.fromEntries(await signedUrls(admin, list)) });
      }
      case "remove": {
        const list = paths();
        if (!list) return json(req, { error: "bad_request", message: "요청이 올바르지 않아요." }, 400);
        return json(req, { removed: await removeFiles(admin, list) });
      }
      case "usage": {
        const [{ data: rows, error }, { data: q, error: qErr }] = await Promise.all([
          admin.from("hub_files").select("app_slug,size").eq("teacher_id", user.id),
          admin.rpc("hub_file_quota_state", { p_teacher: user.id }),
        ]);
        if (error || qErr) throw new Error((error ?? qErr)!.message);
        const apps = new Map<string, { bytes: number; files: number }>();
        for (const r of rows ?? []) {
          const a = apps.get(r.app_slug) ?? { bytes: 0, files: 0 };
          a.bytes += Number(r.size); a.files += 1; apps.set(r.app_slug, a);
        }
        return json(req, {
          apps: [...apps].map(([app_slug, a]) => ({ app_slug, ...a })).sort((x, y) => y.bytes - x.bytes),
          total: Number(q.used), quota: Number(q.quota),
        });
      }
      default:
        return json(req, { error: "bad_request", message: "요청이 올바르지 않아요." }, 400);
    }
  } catch (e) {
    if (e instanceof FileError) return json(req, e.body(), e.status);
    console.error("hub-files:", (e as Error).message);
    return json(req, { error: "server_error", message: "지금은 처리할 수 없어요. 잠시 후 다시 시도해 주세요." }, 500);
  }
});
