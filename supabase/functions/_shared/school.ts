// 교사 소속 학교(2026-12-16). 같은 학교 판단 기준은 나이스 표준 학교 코드(SD_SCHUL_CODE, 7자리).
//  - 교사가 직접 적지 않고 나이스 학교기본정보에서 찾아 고른다(서버 함수 teacher-school). DB 에는 코드·이름·지역만.
//  - 별명 학교(선택): 다른 학교에는 진짜 학교 이름 대신 "반짝별 학교" 같은 별명이 보이게 할 수 있다.
//    별명은 학교마다 하나(표 school_aliases), 같은 학교 선생님 모두에게 함께 적용된다. 쌤허브가 제안한 단어 조합만.
//  - 우리 반 별명(선택, 담임만): profiles.homeroom_nickname("햇살반"). 교사가 내 정보에서 직접 적는다.
//  - 앱이 쓰는 것: schoolOf / schoolsOf / sameSchool / homeroomsOf / classLabel (아래 "앱이 쓰는 함수"). 점수 계산은 앱이 한다.
//  - 위쪽 계산 함수는 Deno·Node 공통(네트워크·DB 없음) → school.test.ts 로 시험한다.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { suggestNicknames } from "./pseudonym.ts";

export const NO_SCHOOL_LABEL = "학교 미등록";
export const ALIAS_CHOICES = 6;

/** 별명 학교 단어 표: 꾸밈말 + 이름 + " 학교" → "반짝별 학교". 진짜 학교 이름과 헷갈리지 않는 말만 */
export const ALIAS_ADJS = [
  "반짝", "푸른", "초록", "노을", "무지개", "햇살", "달빛", "구름", "은하", "새벽",
  "보라", "하늘", "솔솔", "방울", "꿈꾸는", "웃는", "용감한", "씩씩한", "느긋한", "부지런한",
  "포근한", "상냥한", "재빠른", "신나는", "튼튼한", "다정한", "똑똑한", "빛나는", "졸린", "배고픈",
];
export const ALIAS_NOUNS = [
  "별", "고래", "숲", "바다", "토끼", "다람쥐", "펭귄", "부엉이", "거북", "돌고래",
  "여우", "곰", "판다", "수달", "해달", "참새", "나비", "꿀벌", "사슴", "기린",
  "코끼리", "호랑이", "사자", "고양이", "강아지", "도토리", "솔방울", "민들레", "해바라기", "조약돌",
];
export const ALIAS_SUFFIX = " 학교";

/** 나이스 표준 학교 코드: 숫자 7자리(일부 학교 10자리까지 허용) */
export const isSchoolCode = (v: unknown): v is string => typeof v === "string" && /^[0-9]{7,10}$/.test(v);

/** 검색어: 앞뒤 공백·여러 칸을 줄이고 2~30글자. 아니면 null */
export function cleanQuery(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const q = v.replace(/\s+/g, " ").trim();
  return q.length >= 2 && q.length <= 30 ? q : null;
}

export type SchoolHit = { code: string; name: string; region: string; kind: string; address: string; office: string };

/** 나이스 schoolInfo 응답(JSON) → 학교 목록. 데이터 없음(INFO-200)은 빈 목록, 그 밖의 오류는 던진다 */
export function parseNeisSchools(body: unknown): SchoolHit[] {
  const b = body as Record<string, unknown> | null;
  const top = b?.["RESULT"] as { CODE?: string } | undefined;
  if (top?.CODE === "INFO-200") return [];
  if (top?.CODE) throw new Error(`neis_${top.CODE}`);
  const arr = b?.["schoolInfo"];
  if (!Array.isArray(arr)) throw new Error("neis_bad_response");
  const rows = (arr.find((x) => Array.isArray((x as { row?: unknown }).row)) as { row?: Record<string, unknown>[] } | undefined)?.row ?? [];
  const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const out: SchoolHit[] = [];
  for (const r of rows) {
    const code = s(r.SD_SCHUL_CODE), name = s(r.SCHUL_NM);
    if (!isSchoolCode(code) || !name) continue;
    out.push({
      code, name: name.slice(0, 100),
      region: (s(r.LCTN_SC_NM) || s(r.ATPT_OFCDC_SC_NM)).slice(0, 40),
      kind: s(r.SCHUL_KND_SC_NM).slice(0, 20),
      address: s(r.ORG_RDNMA).slice(0, 120),
      office: s(r.ATPT_OFCDC_SC_NM).slice(0, 40),
    });
  }
  return out;
}

/** 나이스 학교기본정보 주소. key 가 없으면 나이스 샘플 호출(한 번에 5개까지) */
export function neisUrl(p: { name?: string; code?: string; key?: string | null; size?: number }): string {
  const u = new URL("https://open.neis.go.kr/hub/schoolInfo");
  u.searchParams.set("Type", "json");
  u.searchParams.set("pIndex", "1");
  u.searchParams.set("pSize", String(p.key ? Math.min(p.size ?? 30, 100) : 5));
  if (p.key) u.searchParams.set("KEY", p.key);
  if (p.name) u.searchParams.set("SCHUL_NM", p.name);
  if (p.code) u.searchParams.set("SD_SCHUL_CODE", p.code);
  return u.toString();
}

/** 별명 후보(이미 다른 학교가 쓰는 별명은 뺌) */
export const suggestAliases = (used: Iterable<string>, n = ALIAS_CHOICES, rand?: () => number) =>
  suggestNicknames(ALIAS_ADJS, ALIAS_NOUNS, [...used].map((a) => a.replace(ALIAS_SUFFIX, "")), n, rand).map((w) => w + ALIAS_SUFFIX);

/** 보낸 별명이 단어 표의 조합인지(직접 지은 말은 받지 않는다) */
export function isListedAlias(v: unknown): v is string {
  if (typeof v !== "string" || !v.endsWith(ALIAS_SUFFIX)) return false;
  const w = v.slice(0, -ALIAS_SUFFIX.length);
  return ALIAS_ADJS.some((a) => w.startsWith(a) && ALIAS_NOUNS.includes(w.slice(a.length)));
}

/** 우리 반 별명: 한글·영문·숫자·띄어쓰기 1~10글자(앞뒤 공백 없음). DB 검사와 같은 규칙 */
export const CLASS_NICK_RE = /^[가-힣A-Za-z0-9]([가-힣A-Za-z0-9 ]{0,8}[가-힣A-Za-z0-9])?$/;
export const isClassNickname = (v: unknown): v is string => typeof v === "string" && CLASS_NICK_RE.test(v);

/** 학급 이름: "4학년 2반", 반 별명이 있으면 "4학년 2반 · 햇살반", 교사가 "반 별명만 보이기"를 켰으면 "햇살반" */
export function classLabel(grade: number | null | undefined, classNo: number | null | undefined, nickname?: string | null, nickOnly = false): string {
  if (nickname && nickOnly) return nickname;
  if (!grade || !classNo) return nickname || "학급";
  const base = `${grade}학년 ${classNo}반`;
  return nickname ? `${base} · ${nickname}` : base;
}

export type School = { code: string; name: string; region: string | null; alias: string | null; label: string };

/** 다른 학교에 보일 이름: 별명이 있으면 별명, 없으면 학교 이름 */
export const publicLabel = (s: { name: string; alias?: string | null } | null | undefined) =>
  !s ? NO_SCHOOL_LABEL : (s.alias || s.name);

/** 두 학교 코드가 같은 학교인지(어느 한쪽이라도 미등록이면 false) */
export const sameCode = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a === b;

// ───────────────── 앱이 쓰는 함수(서버 함수 안에서, 관리자 클라이언트 admin 으로) ─────────────────

type Row = { id: string; school_code: string | null; school_name: string | null; school_region: string | null };

async function aliasMap(admin: SupabaseClient, codes: string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  if (!codes.length) return m;
  const { data, error } = await admin.from("school_aliases").select("school_code,alias").in("school_code", codes);
  if (error) throw error;
  for (const r of data ?? []) m.set(r.school_code as string, r.alias as string);
  return m;
}

/**
 * 여러 교사의 학교를 한 번에. 돌려주는 Map 에는 학교를 등록한 교사만 들어 있다(없으면 "학교 미등록").
 * label = 다른 학교에 보일 이름(별명이 있으면 별명). 같은 학교 화면에는 name 을 써도 된다.
 */
export async function schoolsOf(admin: SupabaseClient, teacherIds: string[]): Promise<Map<string, School>> {
  const ids = [...new Set(teacherIds.filter(Boolean))];
  const out = new Map<string, School>();
  if (!ids.length) return out;
  const { data, error } = await admin.from("profiles").select("id,school_code,school_name,school_region").in("id", ids);
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const aliases = await aliasMap(admin, [...new Set(rows.map((r) => r.school_code).filter((c): c is string => !!c))]);
  for (const r of rows) {
    if (!r.school_code || !r.school_name) continue;
    const alias = aliases.get(r.school_code) ?? null;
    out.set(r.id, { code: r.school_code, name: r.school_name, region: r.school_region, alias, label: publicLabel({ name: r.school_name, alias }) });
  }
  return out;
}

export type Homeroom = { grade: number; classNo: number; nickname: string | null; nickOnly: boolean; label: string };

/**
 * 여러 교사의 담임 반(학년·반·우리 반 별명). 담임이 아닌 교사는 Map 에 없다.
 * 학생 세션의 학년·반이 그 교사의 담임 반과 같을 때만 label 을 쓴다(다른 반 수업이면 classLabel(학년, 반)).
 * label 은 교사가 고른 대로: "4학년 2반 · 햇살반" 또는(반 별명만 보이기) "햇살반".
 */
export async function homeroomsOf(admin: SupabaseClient, teacherIds: string[]): Promise<Map<string, Homeroom>> {
  const ids = [...new Set(teacherIds.filter(Boolean))];
  const out = new Map<string, Homeroom>();
  if (!ids.length) return out;
  const { data, error } = await admin.from("profiles").select("id,homeroom_grade,homeroom_class,homeroom_nickname,homeroom_nick_only").in("id", ids);
  if (error) throw error;
  for (const r of (data ?? []) as { id: string; homeroom_grade: number | null; homeroom_class: number | null; homeroom_nickname: string | null; homeroom_nick_only?: boolean | null }[]) {
    if (!r.homeroom_grade || !r.homeroom_class) continue;
    const nickname = r.homeroom_nickname || null;
    const nickOnly = !!(nickname && r.homeroom_nick_only);
    out.set(r.id, { grade: r.homeroom_grade, classNo: r.homeroom_class, nickname, nickOnly, label: classLabel(r.homeroom_grade, r.homeroom_class, nickname, nickOnly) });
  }
  return out;
}

/** 교사 한 명의 학교. 미등록이면 null */
export async function schoolOf(admin: SupabaseClient, teacherId: string): Promise<School | null> {
  return (await schoolsOf(admin, [teacherId])).get(teacherId) ?? null;
}

/** 두 교사가 같은 학교인지. 둘 중 하나라도 미등록이면 false */
export async function sameSchool(admin: SupabaseClient, a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  if (a === b) return !!(await schoolOf(admin, a));
  const m = await schoolsOf(admin, [a, b]);
  return sameCode(m.get(a)?.code, m.get(b)?.code);
}
