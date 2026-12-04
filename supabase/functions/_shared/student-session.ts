// 학생 세션 조회·연장 (student-join, student-session 함수가 함께 쓴다)
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { contentIdsFor, isSessionToken, REFRESH_BELOW_MS, SESSION_IDLE_MS, tokenHash } from "./student.ts";

export type StudentSession = {
  id: string; student_id: string; teacher_id: string; expires_at: string; max_expires_at: string;
  verify_level: "none" | "picture" | null;   // 입장할 때 확인한 수준(예전 이름 입장 세션은 null)
  // 학생 실명은 없다(가명 방식). name 은 시험 기간에 예전 화면을 위해서만 남겨 둔 칸이라 합칠 때 지운다
  student: { grade: number; class_no: number; number: number | null; nickname: string | null; name?: string | null };
};

/** 유효한 세션만 돌려준다(만료·없음이면 null). 담임 교사가 정지됐으면 무효 */
export async function findSession(admin: SupabaseClient, key: string, token: unknown): Promise<StudentSession | null> {
  if (!isSessionToken(token)) return null;
  const { data } = await admin.from("student_sessions")
    .select("id, student_id, teacher_id, expires_at, max_expires_at, verify_level, student:students(name, grade, class_no, number, nickname), teacher:profiles(teacher_status)")
    .eq("token_hash", await tokenHash(key, token)).maybeSingle();
  if (!data) return null;
  const now = Date.now();
  // deno-lint-ignore no-explicit-any
  const d = data as any;
  if (new Date(d.expires_at).getTime() <= now || new Date(d.max_expires_at).getTime() <= now) return null;
  if (!d.student || d.teacher?.teacher_status !== "verified") return null;
  return d as StudentSession;
}

/** 남은 시간이 10분 미만일 때만 20분 뒤로 연장(최대 시각을 넘지 않음) */
export async function touchSession(admin: SupabaseClient, s: StudentSession): Promise<string> {
  const now = Date.now();
  if (new Date(s.expires_at).getTime() - now >= REFRESH_BELOW_MS) return s.expires_at;
  const next = new Date(Math.min(now + SESSION_IDLE_MS, new Date(s.max_expires_at).getTime())).toISOString();
  await admin.from("student_sessions").update({ expires_at: next, last_seen_at: new Date(now).toISOString() }).eq("id", s.id);
  return next;
}

/**
 * 이 학생이 이 활동(app_slug + content_id)에 들어가도 되는지.
 *  1) 같은 교사가 그 활동에 만든 사용 가능한 링크가 있거나
 *  2) 그 활동이 같은 교사의 진행 중인 수업 흐름에 들어 있고, 그 수업 흐름에 사용 가능한 링크가 있을 때
 * entry: true 면 "앱 첫 화면(APP_ENTRY_ID)" 자격(앱 링크·수업 흐름의 그 앱 단계)이 있어도 그 앱의 다른 콘텐츠에 들어갈 수 있다
 *        (앱 안에서 콘텐츠를 고르는 앱). 콘텐츠가 이 교사 것인지는 앱 서버 함수가 확인한다.
 */
export async function contentAllowed(admin: SupabaseClient, s: StudentSession, app_slug: string, content_id: string, { entry = false } = {}): Promise<boolean> {
  const ids = contentIdsFor(content_id, entry && app_slug !== "flow");
  if (await hasUsableLink(admin, s.teacher_id, app_slug, ids)) return true;
  if (app_slug === "flow") return false;
  // 진행 중(is_live)인 수업 흐름에 든 활동만. 끝난 수업의 활동에는 들어갈 수 없다
  const { data: steps } = await admin.from("lesson_flow_steps").select("flow_id, flow:lesson_flows!inner(is_live)")
    .eq("teacher_id", s.teacher_id).eq("app_slug", app_slug).in("content_id", ids).eq("flow.is_live", true);
  const flowIds = [...new Set((steps ?? []).map((r) => r.flow_id as string))];
  return flowIds.length > 0 && await hasUsableLink(admin, s.teacher_id, "flow", flowIds);
}

async function hasUsableLink(admin: SupabaseClient, teacher_id: string, app_slug: string, content_ids: string[]): Promise<boolean> {
  const { data: links } = await admin.from("share_links").select("expires_at")
    .eq("teacher_id", teacher_id).eq("app_slug", app_slug).in("content_id", content_ids).eq("is_active", true);
  return (links ?? []).some((l) => !l.expires_at || new Date(l.expires_at).getTime() > Date.now());
}

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const isSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v);
