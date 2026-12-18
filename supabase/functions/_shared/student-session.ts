// 학생 세션 조회·연장 (student-join, student-session 함수가 함께 쓴다)
// 세션은 두 가지: kind "student"(학생별 입장, 학생 id 가 있음) · kind "class"(학급으로 입장, 학생을 모름 — 학년·반·교사·링크만)
// 별명으로 입장한 학생(2026-12-18)도 kind "student" 다: 학생 표의 임시 학생(번호 없음, 별명·링크만)이라 학생 id 가 있다.
//   그 세션은 nick_link 가 있고, 들어온 그 링크(앱 바구니면 진행 중인 단계)로만 들어갈 수 있다.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { contentIdsFor, isSessionToken, REFRESH_BELOW_MS, SESSION_IDLE_MS, tokenHash } from "./student.ts";

type SessionBase = {
  id: string; teacher_id: string; expires_at: string; max_expires_at: string;
  grade: number; class_no: number;   // 학생 세션은 그 학생의 학년·반, 학급 세션은 들어온 반
};
/** 학생별 입장 세션. 학생 실명은 없다(쌤허브 학생 개인정보 관리 v1.0, 가명 방식) */
export type StudentKindSession = SessionBase & {
  kind: "student"; student_id: string; link_id: null;
  verify_level: "none" | "picture" | null;   // 입장할 때 확인한 수준(예전 이름 입장 세션은 null)
  student: { grade: number; class_no: number; number: number | null; nickname: string | null };
  /** 별명으로 입장한 임시 학생이면 들어온 링크(아니면 null) */
  nick_link: { id: string; app_slug: string; content_id: string } | null;
};
/** 학급으로 입장한 세션: 어느 학생인지 모른다(학생 id·번호·별명 없음) */
export type ClassKindSession = SessionBase & {
  kind: "class"; student_id: null; link_id: string; verify_level: null; student: null;
  link: { app_slug: string; content_id: string };
};
export type StudentSession = StudentKindSession | ClassKindSession;

const COLS = "id, kind, student_id, teacher_id, expires_at, max_expires_at, verify_level, grade, class_no, link_id, "
  + "student:students(grade, class_no, number, nickname, link_id, nick:share_links(id, app_slug, content_id, entry_mode, is_active, expires_at)), teacher:profiles(teacher_status), "
  + "link:share_links(app_slug, content_id, entry_mode, is_active, expires_at)";

const linkUsable = (l: { is_active: boolean; expires_at: string | null } | null | undefined) =>
  !!l && l.is_active && (!l.expires_at || new Date(l.expires_at).getTime() > Date.now());

/**
 * 유효한 세션만 돌려준다(만료·없음이면 null). 담임 교사가 정지됐으면 무효.
 * 학급 세션은 들어온 링크가 지금도 "학급으로 입장"이고 사용 중일 때만 유효하다(링크를 끄면 바로 끝).
 */
export async function findSession(admin: SupabaseClient, key: string, token: unknown): Promise<StudentSession | null> {
  if (!isSessionToken(token)) return null;
  const { data } = await admin.from("student_sessions").select(COLS).eq("token_hash", await tokenHash(key, token)).maybeSingle();
  if (!data) return null;
  const now = Date.now();
  // deno-lint-ignore no-explicit-any
  const d = data as any;
  if (new Date(d.expires_at).getTime() <= now || new Date(d.max_expires_at).getTime() <= now) return null;
  if (d.teacher?.teacher_status !== "verified") return null;
  const base = { id: d.id, teacher_id: d.teacher_id, expires_at: d.expires_at, max_expires_at: d.max_expires_at };
  if (d.kind === "class") {
    if (!linkUsable(d.link) || d.link.entry_mode !== "class" || !d.grade || !d.class_no) return null;
    return { ...base, kind: "class", student_id: null, link_id: d.link_id, verify_level: null, student: null,
      grade: d.grade, class_no: d.class_no, link: { app_slug: d.link.app_slug, content_id: d.link.content_id } };
  }
  if (!d.student || !d.student_id) return null;
  let nick_link: StudentKindSession["nick_link"] = null;
  if (d.student.link_id) {
    // 별명 학생: 들어온 링크가 지금도 "별명으로 입장"이고 사용 중일 때만(링크를 끄면 바로 끝)
    const l = d.student.nick;
    if (!linkUsable(l) || l.entry_mode !== "nick") return null;
    nick_link = { id: l.id, app_slug: l.app_slug, content_id: l.content_id };
  }
  const { grade, class_no, number, nickname } = d.student;
  return { ...base, kind: "student", student_id: d.student_id, link_id: null, verify_level: d.verify_level ?? null,
    student: { grade, class_no, number, nickname }, grade, class_no, nick_link };
}

/** 남은 시간이 10분 미만일 때만 20분 뒤로 연장(최대 시각을 넘지 않음) */
export async function touchSession(admin: SupabaseClient, s: { id: string; expires_at: string; max_expires_at: string }): Promise<string> {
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
 * 학급 세션은 들어온 그 링크(앱 링크면 그 활동, 앱 바구니 링크면 그 바구니의 진행 중인 단계)로만 들어갈 수 있다.
 */
export async function contentAllowed(admin: SupabaseClient, s: StudentSession, app_slug: string, content_id: string, { entry = false } = {}): Promise<boolean> {
  const ids = contentIdsFor(content_id, entry && app_slug !== "flow");
  if (s.kind === "class") return linkContentAllowed(admin, s.link, s.teacher_id, app_slug, ids);
  if (s.nick_link) return linkContentAllowed(admin, s.nick_link, s.teacher_id, app_slug, ids);
  if (await hasUsableLink(admin, s.teacher_id, app_slug, ids)) return true;
  if (app_slug === "flow") return false;
  // 진행 중(is_live)인 수업 흐름에 든 활동만. 끝난 수업의 활동에는 들어갈 수 없다
  const { data: steps } = await admin.from("lesson_flow_steps").select("flow_id, flow:lesson_flows!inner(is_live)")
    .eq("teacher_id", s.teacher_id).eq("app_slug", app_slug).in("content_id", ids).eq("flow.is_live", true);
  const flowIds = [...new Set((steps ?? []).map((r) => r.flow_id as string))];
  return flowIds.length > 0 && await hasUsableLink(admin, s.teacher_id, "flow", flowIds);
}

/** 들어온 그 링크로만(학급 세션·별명 학생): 앱 링크면 그 활동, 앱 바구니 링크면 그 바구니의 진행 중인 단계 */
async function linkContentAllowed(admin: SupabaseClient, link: { app_slug: string; content_id: string }, teacher_id: string, app_slug: string, ids: string[]): Promise<boolean> {
  if (link.app_slug === app_slug) return ids.includes(link.content_id.toLowerCase());
  if (link.app_slug !== "flow" || app_slug === "flow") return false;
  const { data: steps } = await admin.from("lesson_flow_steps").select("flow_id, flow:lesson_flows!inner(is_live)")
    .eq("flow_id", link.content_id).eq("teacher_id", teacher_id).eq("app_slug", app_slug).in("content_id", ids).eq("flow.is_live", true);
  return (steps ?? []).length > 0;
}

/** 앱들이 모두 "학급으로 입장"을 허락했는지(관리자 앱 등록 표 apps.class_entry). 앱이 없으면 false */
export const appsAllowClass = (admin: SupabaseClient, slugs: string[]) => appsAllow(admin, slugs, "class_entry");
/** 앱들이 모두 "별명으로 입장"을 허락했는지(관리자 앱 등록 표 apps.nick_entry). 앱이 없으면 false */
export const appsAllowNick = (admin: SupabaseClient, slugs: string[]) => appsAllow(admin, slugs, "nick_entry");

async function appsAllow(admin: SupabaseClient, slugs: string[], col: "class_entry" | "nick_entry"): Promise<boolean> {
  const list = [...new Set(slugs)];
  if (!list.length) return false;
  const { data } = await admin.from("apps").select(`slug, ${col}`).in("slug", list);
  // deno-lint-ignore no-explicit-any
  return (data ?? []).length === list.length && (data ?? []).every((a: any) => a[col] === true);
}

/** 이 세션이 이 앱에 들어갈 수 없는 입장 방식인지: 학급 세션은 학급 허용(+앱 서버 classEntry), 별명 학생은 별명 허용 앱만 */
export async function entryBlocked(admin: SupabaseClient, s: StudentSession, app_slug: string, classEntry = true): Promise<"class" | "nick" | null> {
  if (s.kind === "class") return classEntry && await appsAllowClass(admin, [app_slug]) ? null : "class";
  if (s.nick_link) return await appsAllowNick(admin, [app_slug]) ? null : "nick";
  return null;
}

async function hasUsableLink(admin: SupabaseClient, teacher_id: string, app_slug: string, content_ids: string[]): Promise<boolean> {
  const { data: links } = await admin.from("share_links").select("expires_at")
    .eq("teacher_id", teacher_id).eq("app_slug", app_slug).in("content_id", content_ids).eq("is_active", true);
  return (links ?? []).some((l) => !l.expires_at || new Date(l.expires_at).getTime() > Date.now());
}

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const isSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v);
