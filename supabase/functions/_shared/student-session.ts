// 학생 세션 조회·연장 (student-join, student-session 함수가 함께 쓴다)
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { isSessionToken, REFRESH_BELOW_MS, SESSION_IDLE_MS, tokenHash } from "./student.ts";

export type StudentSession = {
  id: string; student_id: string; teacher_id: string; expires_at: string; max_expires_at: string;
  student: { name: string; grade: number; class_no: number };
};

/** 유효한 세션만 돌려준다(만료·없음이면 null). 담임 교사가 정지됐으면 무효 */
export async function findSession(admin: SupabaseClient, key: string, token: unknown): Promise<StudentSession | null> {
  if (!isSessionToken(token)) return null;
  const { data } = await admin.from("student_sessions")
    .select("id, student_id, teacher_id, expires_at, max_expires_at, student:students(name, grade, class_no), teacher:profiles(teacher_status)")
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
