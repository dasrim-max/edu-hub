// 앱의 학생용 서버 함수가 함께 쓰는 입구: 요청 형식·학생 세션·활동 참여 자격을 한 번에 확인한다.
//   const r = await studentRequest(req, "poll");  if ("res" in r) return r.res;
// 앱 안에서 학생이 콘텐츠(보드·미션 세트)를 고르는 앱은 { entry: true }: 앱 첫 화면 자격(앱 링크·수업 흐름의 그 앱 단계)으로도 통과한다.
//   const r = await studentRequest(req, "weather", { entry: true });   // 이때 content_id 가 이 교사 것(또는 공개된 것)인지는 앱이 확인한다
// "학급으로 입장"을 받는 앱은 { classEntry: true } 를 주고, 관리자 앱 등록에서 "학급으로 입장 허용"도 켠다(둘 다 있어야 통과).
//   const r = await studentRequest(req, "landgame", { classEntry: true });
//   r.s.kind === "class" 면 학생을 모른다: r.s.student_id 는 null, r.s.teacher_id·r.s.grade·r.s.class_no 로 학급 기록
//   classEntry 를 주지 않은 앱에 학급 세션이 오면 403 "class_not_allowed"(r.s 는 늘 학생 세션)
// "별명으로 입장"한 학생(2026-12-18)은 학생 세션 그대로다(r.s.student_id 있음, r.s.student.number 는 null, r.s.nick_link 있음).
//   관리자 앱 등록에서 "별명으로 입장 허용"을 켠 앱만 통과한다(앱 코드 옵션은 없음). 수업이 끝나면 그 학생 줄이 지워지므로
//   앱 표의 student_id 외래 키는 cascade(함께 지움) 또는 set null 이어야 한다. 여러 차시 기록(시즌 순위 등)에는 r.s.nick_link 가 있는 학생을 넣지 않는다
// 앱 사용량 한도(2026-12-19): 통과할 때마다 앱별 이번 달 호출 수를 센다. 관리자가 정한 한도를 다 썼으면 429 app_quota, 멈춘 앱이면 503 app_paused
//   (학생 화면의 me.call 이 알아서 "이번 달 사용량을 다 썼어요" 화면으로 바꾼다. 앱이 할 일 없음)
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, hmacKey, json, preflight } from "./common.ts";
import { contentAllowed, entryBlocked, findSession, isUuid, type StudentKindSession, type StudentSession } from "./student-session.ts";
import { quotaBody, quotaStatus, usageHit } from "./quota.ts";

export type StudentRequest<S extends StudentSession = StudentKindSession> = { admin: SupabaseClient; s: S; b: Record<string, unknown>; content_id: string };

export const CLASS_NOT_ALLOWED = { error: "class_not_allowed", message: "이 활동은 학급으로 들어와서는 참여할 수 없어요. 선생님께 확인해 주세요." };
export const NICK_NOT_ALLOWED = { error: "nick_not_allowed", message: "이 활동은 별명으로 들어와서는 참여할 수 없어요. 선생님께 확인해 주세요." };

export async function studentRequest(req: Request, appSlug: string, opt?: { entry?: boolean; classEntry?: false }): Promise<{ res: Response } | StudentRequest<StudentKindSession>>;
export async function studentRequest(req: Request, appSlug: string, opt: { entry?: boolean; classEntry: true }): Promise<{ res: Response } | StudentRequest<StudentSession>>;
export async function studentRequest(req: Request, appSlug: string, { entry = false, classEntry = false }: { entry?: boolean; classEntry?: boolean } = {}): Promise<{ res: Response } | StudentRequest<StudentSession>> {
  const pre = preflight(req);
  if (pre) return { res: pre };
  if (req.method !== "POST") return { res: json(req, { error: "method_not_allowed" }, 405) };
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return { res: json(req, { error: "bad_request" }, 400) }; }
  if (!b || typeof b !== "object" || !isUuid(b.content_id)) return { res: json(req, { error: "bad_request" }, 400) };

  const admin = adminClient();
  const s = await findSession(admin, await hmacKey(), b.session_token);
  if (!s) return { res: json(req, { error: "session_expired", message: "입장 시간이 끝났어요. 다시 들어와 주세요." }, 401) };
  const blocked = await entryBlocked(admin, s, appSlug, classEntry);
  if (blocked) return { res: json(req, blocked === "class" ? CLASS_NOT_ALLOWED : NICK_NOT_ALLOWED, 403) };
  if (!(await contentAllowed(admin, s, appSlug, b.content_id, { entry }))) {
    return { res: json(req, { error: "not_allowed", message: "이 활동은 지금 참여할 수 없어요. 선생님께 확인해 주세요." }, 403) };
  }
  // 앱 사용량 한도(2026-12-19): 호출을 한 번 세고, 이번 달 한도를 다 썼거나 관리자가 멈춘 앱이면 막는다(429 app_quota · 503 app_paused)
  const quota = await usageHit(admin, appSlug, s.teacher_id);   // 관리자가 지정한 교사의 학생은 따로 세고 막지 않음
  if (quota !== "ok") return { res: json(req, quotaBody(quota), quotaStatus(quota)) };
  return { admin, s, b, content_id: b.content_id };
}
