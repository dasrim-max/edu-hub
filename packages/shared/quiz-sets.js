// 문제 꾸러미 세트 읽고 쓰기(교사 화면 공통: 포털 "문제 꾸러미" 화면, 게임 설정의 고르기 조각). 설계: docs/문제-꾸러미-설계.md
//   import { listMySets, listSharedSets, loadItems, saveSet, shareSet, copySet, reportSet, deleteSet } from "/shared/quiz-sets.js";
// sb = hub.sb(로그인한 교사). 권한은 DB 가 지킨다(내 세트만 고침, 공개 세트는 범위에 맞는 교사만 읽기·복사).
// 세트 문제 모양: { kind: "short"|"choice"|"ox", prompt, choices?, answers }. 학생에게 내는 것은 서버(loadSets + makeQuestion)가 한다.
export { SUBJECTS, KIND_LABEL, MAX_ITEMS, rowsToItems, tablesToItems, parseTsv, TEMPLATE_CSV } from "./quiz-import.js";

const COLS = "id, teacher_id, title, subject, grade, visibility, origin, source_note, item_count, updated_at";
/** DB 오류 → 한국어 문구(우리 DB 함수가 낸 한국어 문구는 그대로) */
export function setError(error) {
  const m = String(error?.message || "");
  if (/[가-힣]/.test(m)) return m;
  if (error?.code === "42501") return "권한이 없어요. 로그인과 선생님 인증을 확인해 주세요.";
  if (/Failed to fetch|network/i.test(m)) return "인터넷 연결이 불안정해요. 다시 해 주세요.";
  if (/quiz_sets|quiz_set_|does not exist|schema cache/i.test(m)) return "문제 꾸러미 기능이 아직 켜지지 않았어요(DB 변경 적용 필요).";
  return "처리하지 못했어요. 잠시 뒤에 다시 해 주세요.";
}
const take = ({ data, error }) => { if (error) throw new Error(setError(error)); return data; };

/** 내 세트(최근 고친 순) */
export async function listMySets(sb, uid) {
  return take(await sb.from("quiz_sets").select(COLS).eq("teacher_id", uid).order("updated_at", { ascending: false }).limit(200)) || [];
}
/** 공개 세트: scope "school"(우리 학교) | "public"(쌤허브 전체). 만든 사람은 author("○○초등학교 선생님") */
export async function listSharedSets(sb, scope, q = "") {
  return take(await sb.rpc("quiz_sets_shared", { p_scope: scope === "school" ? "school" : "public", p_query: q || null })) || [];
}
/** 세트 문제(읽을 수 있는 세트만) */
export async function loadItems(sb, setId) {
  return take(await sb.from("quiz_items").select("kind, prompt, choices, answers").eq("set_id", setId).order("pos")) || [];
}
/** 여러 세트 문제를 한 번에: { 세트 id: [문제…] } (게임 설정 미리 보기용) */
export async function loadItemsOf(sb, ids) {
  if (!ids?.length) return {};
  const rows = take(await sb.from("quiz_items").select("set_id, kind, prompt, choices, answers").in("set_id", ids).order("pos")) || [];
  const out = {};
  for (const r of rows) (out[r.set_id] ||= []).push({ kind: r.kind, prompt: r.prompt, choices: r.choices, answers: r.answers });
  return out;
}
/** 저장(새로 만들기면 id 없음) → 세트 id. origin "imported" = 가져온 문제(다시 공개 못 함) */
export async function saveSet(sb, { id = null, title, subject = "etc", grade = null, items, origin = "own", source = null }) {
  return take(await sb.rpc("quiz_set_save", { p_id: id, p_title: title, p_subject: subject, p_grade: grade, p_items: items, p_origin: origin, p_source: source }));
}
/** 공개 범위: "private" | "school" | "public". 나만이 아니면 checked(저작권 확인) 필수 */
export async function shareSet(sb, id, visibility, checked, source = null) {
  return take(await sb.rpc("quiz_set_share", { p_id: id, p_visibility: visibility, p_checked: !!checked, p_source: source }));
}
/** 공개 세트를 내 세트로 복사 → 새 세트 id */
export async function copySet(sb, id) { return take(await sb.rpc("quiz_set_copy", { p_id: id })); }
/** 저작권 문제 알리기 */
export async function reportSet(sb, id, reason = "") { take(await sb.rpc("quiz_set_report", { p_id: id, p_reason: reason || null })); }
export async function deleteSet(sb, id) { take(await sb.from("quiz_sets").delete().eq("id", id)); }
