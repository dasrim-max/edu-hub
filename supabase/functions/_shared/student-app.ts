// 앱의 학생용 서버 함수가 함께 쓰는 입구: 요청 형식·학생 세션·활동 참여 자격을 한 번에 확인한다.
//   const r = await studentRequest(req, "poll");  if ("res" in r) return r.res;
// 앱 안에서 학생이 콘텐츠(보드·미션 세트)를 고르는 앱은 { entry: true }: 앱 첫 화면 자격(앱 링크·수업 흐름의 그 앱 단계)으로도 통과한다.
//   const r = await studentRequest(req, "weather", { entry: true });   // 이때 content_id 가 이 교사 것(또는 공개된 것)인지는 앱이 확인한다
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, hmacKey, json, preflight } from "./common.ts";
import { contentAllowed, findSession, isUuid, type StudentSession } from "./student-session.ts";

export type StudentRequest = { admin: SupabaseClient; s: StudentSession; b: Record<string, unknown>; content_id: string };

export async function studentRequest(req: Request, appSlug: string, { entry = false } = {}): Promise<{ res: Response } | StudentRequest> {
  const pre = preflight(req);
  if (pre) return { res: pre };
  if (req.method !== "POST") return { res: json(req, { error: "method_not_allowed" }, 405) };
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return { res: json(req, { error: "bad_request" }, 400) }; }
  if (!b || typeof b !== "object" || !isUuid(b.content_id)) return { res: json(req, { error: "bad_request" }, 400) };

  const admin = adminClient();
  const s = await findSession(admin, await hmacKey(), b.session_token);
  if (!s) return { res: json(req, { error: "session_expired", message: "입장 시간이 끝났어요. 다시 들어와 주세요." }, 401) };
  if (!(await contentAllowed(admin, s, appSlug, b.content_id, { entry }))) {
    return { res: json(req, { error: "not_allowed", message: "이 활동은 지금 참여할 수 없어요. 선생님께 확인해 주세요." }, 403) };
  }
  return { admin, s, b, content_id: b.content_id };
}
