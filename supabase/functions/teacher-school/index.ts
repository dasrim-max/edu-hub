// 교사 소속 학교 등록(2026-12-16). 로그인 + 교사 인증 교사만. 학교는 직접 적지 않고 나이스 학교기본정보에서 찾아 고른다.
//   서버 비밀 NEIS_API_KEY(나이스 교육정보 개방 포털 인증키)가 있으면 한 번에 30개, 없으면 나이스 샘플 호출(5개).
//   profiles.school_* 칸은 화면에서 직접 고칠 수 없다(열 권한 없음) → 이 함수가 나이스에서 확인한 값만 저장한다.
//   action:
//     get                    내 학교 { school: {code,name,region}|null, alias: {alias, mine}|null }
//     search { q }           학교 이름으로 찾기 → { schools: [{code,name,region,kind,address,office}], limited }
//     set { code }           이 학교로 등록·변경(전근). 이름·지역은 나이스 값으로 저장
//     clear                  학교 지우기("학교 미등록")
//     alias_suggest          별명 학교 후보 6개(다른 학교가 쓰는 별명은 뺌)
//     alias_set { alias }    우리 학교 별명 정하기·바꾸기(같은 학교 선생님 모두에게 적용)
//     alias_clear            별명 끄기(정한 선생님만. 정한 선생님이 학교를 떠났으면 누구나)
// 공통 함수(앱 서버 함수용): _shared/school.ts 의 schoolOf / schoolsOf / sameSchool
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, json, preflight, requireUser } from "../_shared/common.ts";
import { cleanQuery, isListedAlias, isSchoolCode, neisUrl, parseNeisSchools, suggestAliases, type SchoolHit } from "../_shared/school.ts";

const err = (req: Request, error: string, message: string, status = 400) => json(req, { error, message }, status);

async function neis(p: { name?: string; code?: string }): Promise<{ hits: SchoolHit[]; limited: boolean }> {
  const key = Deno.env.get("NEIS_API_KEY") || null;
  const res = await fetch(neisUrl({ ...p, key }), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`neis_http_${res.status}`);
  return { hits: parseNeisSchools(await res.json()), limited: !key };
}

async function mySchool(admin: SupabaseClient, uid: string) {
  const { data } = await admin.from("profiles").select("school_code,school_name,school_region").eq("id", uid).maybeSingle();
  if (!data?.school_code) return { school: null, alias: null };
  const { data: a } = await admin.from("school_aliases").select("alias,set_by").eq("school_code", data.school_code).maybeSingle();
  return {
    school: { code: data.school_code, name: data.school_name, region: data.school_region },
    alias: a ? { alias: a.alias, mine: a.set_by === uid } : null,
  };
}

/** 그 학교에 등록한 선생님이 아무도 없으면 학교 별명도 지운다 */
async function dropOrphanAlias(admin: SupabaseClient, code: string | null) {
  if (!code) return;
  const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("school_code", code);
  if (!count) await admin.from("school_aliases").delete().eq("school_code", code);
}

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  const admin = adminClient();
  const user = await requireUser(req, admin);
  if (!user) return err(req, "unauthorized", "로그인이 필요합니다.", 401);
  const { data: prof } = await admin.from("profiles").select("teacher_status,school_code").eq("id", user.id).maybeSingle();
  if (prof?.teacher_status !== "verified") return err(req, "not_verified", "교사 인증을 마친 계정만 학교를 등록할 수 있어요.", 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return err(req, "bad_request", "요청 형식이 올바르지 않습니다."); }
  const action = body?.action;

  try {
    if (action === "get") return json(req, await mySchool(admin, user.id));

    if (action === "search") {
      const q = cleanQuery(body.q);
      if (!q) return err(req, "bad_query", "학교 이름을 두 글자 이상 적어 주세요.");
      const { hits, limited } = await neis({ name: q });
      return json(req, { schools: hits, limited });
    }

    if (action === "set") {
      if (!isSchoolCode(body.code)) return err(req, "bad_code", "학교를 목록에서 골라 주세요.");
      const { hits } = await neis({ code: body.code });
      const s = hits.find((h) => h.code === body.code);
      if (!s) return err(req, "school_not_found", "나이스에서 이 학교를 찾지 못했어요. 다시 찾아 주세요.", 404);
      const before = prof.school_code as string | null;
      const { error } = await admin.from("profiles")
        .update({ school_code: s.code, school_name: s.name, school_region: s.region || null, school_set_at: new Date().toISOString() })
        .eq("id", user.id);
      if (error) throw error;
      if (before && before !== s.code) await dropOrphanAlias(admin, before);
      return json(req, await mySchool(admin, user.id));
    }

    if (action === "clear") {
      const { error } = await admin.from("profiles")
        .update({ school_code: null, school_name: null, school_region: null, school_set_at: null }).eq("id", user.id);
      if (error) throw error;
      await dropOrphanAlias(admin, prof.school_code as string | null);
      return json(req, { school: null, alias: null });
    }

    const code = prof.school_code as string | null;
    if (action === "alias_suggest" || action === "alias_set" || action === "alias_clear") {
      if (!code) return err(req, "no_school", "먼저 소속 학교를 등록해 주세요.");
    }

    if (action === "alias_suggest") {
      const { data } = await admin.from("school_aliases").select("alias");
      return json(req, { choices: suggestAliases((data ?? []).map((r) => r.alias as string)) });
    }

    if (action === "alias_set") {
      if (!isListedAlias(body.alias)) return err(req, "bad_alias", "쌤허브가 보여 준 별명 중에서 골라 주세요.");
      const { error } = await admin.from("school_aliases")
        .upsert({ school_code: code, alias: body.alias, set_by: user.id, set_at: new Date().toISOString() }, { onConflict: "school_code" });
      if (error) {
        if (error.code === "23505") return err(req, "alias_taken", "방금 다른 학교가 고른 별명이에요. 다른 별명을 골라 주세요.", 409);
        throw error;
      }
      return json(req, await mySchool(admin, user.id));
    }

    if (action === "alias_clear") {
      const { data: a } = await admin.from("school_aliases").select("set_by").eq("school_code", code).maybeSingle();
      if (a && a.set_by && a.set_by !== user.id) {
        const { data: setter } = await admin.from("profiles").select("school_code").eq("id", a.set_by).maybeSingle();
        if (setter?.school_code === code) return err(req, "alias_not_mine", "별명은 정한 선생님만 끌 수 있어요. 다른 별명으로 바꾸는 것은 할 수 있어요.", 403);
      }
      await admin.from("school_aliases").delete().eq("school_code", code);
      return json(req, await mySchool(admin, user.id));
    }

    return err(req, "bad_action", "알 수 없는 요청입니다.");
  } catch (e) {
    const m = (e as Error).message || "";
    console.error("teacher-school failed:", action, m);
    if (m.startsWith("neis_") || (e as Error).name === "TimeoutError") {
      return err(req, "neis_failed", "나이스 학교 정보를 불러오지 못했어요. 잠시 후 다시 해 주세요.", 502);
    }
    return err(req, "server_error", "처리하지 못했어요. 잠시 후 다시 해 주세요.", 500);
  }
});
