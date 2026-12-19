// 문제 꾸러미 세트 읽기(게임 앱 서버 함수용, 설계: docs/문제-꾸러미-설계.md 5장).
//   const sets = await loadSets(admin, teacherId, pack);          // 꾸러미의 sets 중 이 선생님이 쓸 수 있는 세트 문제만
//   const q = makeQuestion(normPack(pack), rnd, { sets });        // 수학 차시와 섞여도 됨
// 쓸 수 있는 세트: 그 선생님 것 + 쌤허브 전체 공개 + 같은 학교(나이스 학교 코드) 공개. 읽지 못한 세트는 빠진다(문제가 없으면 기본 수학 문제).
// 경기를 시작할 때 한 번 읽어 경기(방) 설정에 복사해 두면, 도중에 세트가 고쳐지거나 지워져도 경기는 그대로다.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { normPack } from "./quiz.js";

export type SetItem = { kind: "short" | "choice" | "ox"; prompt: string; choices: string[] | null; answers: string[] };

export async function loadSets(admin: SupabaseClient, teacherId: string, pack: unknown): Promise<Record<string, SetItem[]>> {
  const ids: string[] = (normPack(pack) as { sets?: string[] } | null)?.sets ?? [];
  if (!ids.length) return {};
  const [{ data: sets }, { data: me }] = await Promise.all([
    admin.from("quiz_sets").select("id, teacher_id, visibility").in("id", ids),
    admin.from("profiles").select("school_code").eq("id", teacherId).maybeSingle(),
  ]);
  const owners = [...new Set((sets ?? []).filter((s) => s.visibility === "school" && s.teacher_id !== teacherId).map((s) => s.teacher_id))];
  const schools = new Map<string, string | null>();
  if (owners.length) {
    const { data } = await admin.from("profiles").select("id, school_code").in("id", owners);
    for (const p of data ?? []) schools.set(p.id, p.school_code);
  }
  const ok = (sets ?? []).filter((s) => s.teacher_id === teacherId || s.visibility === "public"
    || (s.visibility === "school" && me?.school_code && schools.get(s.teacher_id) === me.school_code)).map((s) => s.id);
  if (!ok.length) return {};
  const { data: items } = await admin.from("quiz_items").select("set_id, pos, kind, prompt, choices, answers").in("set_id", ok).order("pos");
  const out: Record<string, SetItem[]> = {};
  for (const it of items ?? []) (out[it.set_id] ||= []).push({ kind: it.kind, prompt: it.prompt, choices: it.choices, answers: it.answers });
  return out;
}
