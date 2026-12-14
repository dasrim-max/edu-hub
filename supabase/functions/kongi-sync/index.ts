// 할 일 콩이 — 폰 메모함 · 내 할 일 동기화(1단계). 서버 규칙: docs/콩이-동기화-서버.md
//   로그인 + 교사 인증 교사만. 서버에는 잠근 글(cipher)만 오간다(열쇠는 기기에만).
//   부르는 사람: (1) 기기 출입증 Authorization: Bearer kd1_… (PC 콩이·폰 콩이 메모) 또는 (2) 쌤허브 로그인(JWT)
//   action:
//     link_start { name, kind }        로그인 없이. [쌤허브 연결] 한 번용 번호(5분) → { code, secret, url }
//     link_info { code }               로그인. 연결 화면에 보일 기기 이름
//     link_approve { code }            로그인 + 인증. 그 번호에 이 계정을 연결
//     link_poll { code, secret }       로그인 없이(콩이가 2초마다). 승인됐으면 출입증을 한 번 돌려주고 번호를 지운다
//     device_register { name, kind }   로그인 + 인증. 이 기기(폰) 출입증 발급
//     status                           출입증·로그인. 내 기기 정보(연결이 살아 있는지 확인)
//     pull { since | after, inbox }    할 일 바뀐 것(+ 폰 메모함) 받기. more 면 cursor 를 after 로 이어 받기
//     push { items }                   할 일 올리기(나중에 고친 것만 반영)
//     inbox_put { cipher }             폰 메모 한 줄 넣기
//     inbox_ack { ids }                가져간 폰 메모 지우기(PC 콩이)
//     inbox_status { ids }             보낸 폰 메모가 아직 기다리는지(폰)
//     devices                          연결된 기기 목록
//     revoke { device_id }             기기 연결 끊기
//     items_clear                      서버의 내 할 일 모두 지우기(동기화 끄기)
//   2단계 그룹(출입증·로그인): group_create · group_peek · group_join · group_list · group_members · group_rename_me · group_leave
//     group_pull · group_push · group_set · group_member_set · group_kick · group_delete — 일은 DB 함수 public.kongi_group 이 한다
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient, requireUser } from "../_shared/common.ts";
import {
  checkPushItems, cleanKind, cleanName, deviceTokenOf, isCipher, isCode, isJoin, isStamp, isUuid, newToken, randomId, sha256Hex, sinceOf,
  LINK_MINUTES, MAX_DEVICES, MAX_GROUP_CIPHER, MAX_INBOX, MAX_INBOX_CIPHER, MAX_PULL,
} from "../_shared/kongi.ts";

// 출입증·로그인 JWT 는 쿠키가 아니라 머리글로만 오므로 어느 곳(PC 콩이 프로그램 등)에서 불러도 된다
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const fail = (status: number, error: string, message: string) => json({ error, message }, status);
const BAD = () => fail(400, "bad_request", "요청이 올바르지 않아요.");
const SITE = () => (Deno.env.get("KONGI_SITE_URL") || "https://ssamhub.com").replace(/\/+$/, "");
const MAX_BODY = 6 * 1024 * 1024;

type Caller = { owner: string; deviceId: string | null };

async function isVerified(admin: SupabaseClient, uid: string): Promise<boolean> {
  const { data } = await admin.from("profiles").select("teacher_status").eq("id", uid).maybeSingle();
  return data?.teacher_status === "verified";
}

/** 출입증 또는 로그인으로 누구인지 확인. 실패하면 Response */
async function caller(req: Request, admin: SupabaseClient): Promise<Caller | Response> {
  const token = deviceTokenOf(req);
  if (token) {
    const { data: d } = await admin.from("kongi_devices").select("id,owner,last_seen,revoked_at")
      .eq("token_hash", await sha256Hex(token)).maybeSingle();
    const yearAgo = Date.now() - 365 * 86_400_000;
    if (!d || d.revoked_at || Date.parse(d.last_seen) < yearAgo) {
      return fail(401, "device_revoked", "이 기기의 쌤허브 연결이 끊겼어요. 다시 연결해 주세요.");
    }
    if (!(await isVerified(admin, d.owner))) return fail(403, "not_verified", "교사 인증을 마친 계정만 쓸 수 있어요.");
    // 마지막 사용 갱신(10분에 한 번만): 1년 안 쓰면 끊긴다
    if (Date.now() - Date.parse(d.last_seen) > 10 * 60_000) {
      await admin.from("kongi_devices").update({ last_seen: new Date().toISOString() }).eq("id", d.id);
    }
    return { owner: d.owner, deviceId: d.id };
  }
  const user = await requireUser(req, admin);
  if (!user) return fail(401, "unauthorized", "로그인이 필요해요. 다시 로그인해 주세요.");
  if (!(await isVerified(admin, user.id))) return fail(403, "not_verified", "교사 인증을 마친 계정만 쓸 수 있어요.");
  return { owner: user.id, deviceId: null };
}

/** 새 기기 + 출입증(해시만 저장). 기기 수가 넘치면 null */
async function issueDevice(admin: SupabaseClient, owner: string, name: string, kind: "pc" | "phone") {
  const { count } = await admin.from("kongi_devices").select("id", { count: "exact", head: true }).eq("owner", owner).is("revoked_at", null);
  if ((count ?? 0) >= MAX_DEVICES) return null;
  const token = newToken();
  const { data, error } = await admin.from("kongi_devices").insert({ owner, name, kind, token_hash: await sha256Hex(token) }).select("id").single();
  if (error) throw error;
  return { token, device_id: data.id as string };
}
const TOO_MANY_DEVICES = () => fail(409, "too_many_devices", `연결된 기기가 ${MAX_DEVICES}개예요. 쓰지 않는 기기를 끊고 다시 해 주세요.`);

async function findLink(admin: SupabaseClient, code: string) {
  const { data } = await admin.from("kongi_link").select("code_hash,secret_hash,name,kind,owner,expires_at")
    .eq("code_hash", await sha256Hex(code)).maybeSingle();
  return data;
}
const EXPIRED = () => json({ status: "expired", message: "연결 번호가 지났어요. 콩이에서 [쌤허브 연결]을 다시 눌러 주세요." });

// ---- 2단계 그룹 ----
const GROUP_ERR: Record<string, [number, string]> = {
  bad_request: [400, "요청이 올바르지 않아요."],
  not_member: [403, "이 그룹의 구성원이 아니에요."],
  group_read_only: [403, "그룹 일정은 만든 사람·관리자만 고칠 수 있어요."],
  owner_only: [403, "그룹을 만든 사람만 할 수 있어요."],
  group_not_found: [404, "그룹을 찾지 못했어요. 코드를 다시 확인해 주세요."],
  member_not_found: [404, "그 선생님을 찾지 못했어요."],
  group_exists: [409, "같은 그룹이 이미 있어요. 다시 만들어 주세요."],
  group_full: [409, "그룹 구성원이 가득 찼어요(50명)."],
  too_many_groups: [409, "그룹은 10개까지 들어갈 수 있어요."],
  too_many_items: [409, "그룹 일정이 너무 많아요(2000개). 지난 일정을 정리해 주세요."],
  too_many_tries: [429, "코드를 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요."],
};
const groupFail = (code: string) => { const [st, msg] = GROUP_ERR[code] ?? GROUP_ERR.bad_request; return fail(st, code in GROUP_ERR ? code : "bad_request", msg); };
const isGroupCipher = (v: unknown) => isCipher(v, MAX_GROUP_CIPHER);

/** 그룹 action → DB 함수 인자(검사). 맞지 않으면 null */
async function groupArgs(b: Record<string, unknown>): Promise<[string, Record<string, unknown>] | null> {
  const gid = isUuid(b.group_id) ? b.group_id : null;
  switch (b.action) {
    case "group_create":
      if (!gid || !isJoin(b.join) || !isGroupCipher(b.name_cipher) || !isGroupCipher(b.my_name_cipher)) return null;
      return ["create", { group_id: gid, join_hash: await sha256Hex(b.join), name_cipher: b.name_cipher, my_name_cipher: b.my_name_cipher }];
    case "group_peek":
      return isJoin(b.join) ? ["peek", { join_hash: await sha256Hex(b.join) }] : null;
    case "group_join":
      if (!isJoin(b.join) || !isGroupCipher(b.my_name_cipher)) return null;
      return ["join", { join_hash: await sha256Hex(b.join), my_name_cipher: b.my_name_cipher }];
    case "group_list":
      return ["list", {}];
    case "group_members": case "group_leave": case "group_delete":
      return gid ? [String(b.action).slice(6), { group_id: gid }] : null;
    case "group_rename_me":
      return gid && isGroupCipher(b.my_name_cipher) ? ["rename_me", { group_id: gid, my_name_cipher: b.my_name_cipher }] : null;
    case "group_pull": {
      if (!gid) return null;
      const after = isStamp(b.after) ? b.after : null;
      return ["pull", { group_id: gid, gt: after ?? sinceOf(b.since), limit: MAX_PULL, after, since: after ? null : (isStamp(b.since) ? b.since : null) }];
    }
    case "group_push": {
      const items = checkPushItems(b.items);
      return gid && items ? ["push", { group_id: gid, items }] : null;
    }
    case "group_set": {
      const name = b.name_cipher === undefined ? undefined : isGroupCipher(b.name_cipher) ? b.name_cipher : null;
      const open = b.open === undefined ? undefined : typeof b.open === "boolean" ? b.open : null;
      if (!gid || name === null || open === null || (name === undefined && open === undefined)) return null;
      return ["set", { group_id: gid, ...(name !== undefined ? { name_cipher: name } : {}), ...(open !== undefined ? { open } : {}) }];
    }
    case "group_member_set":
      return gid && isUuid(b.user_id) && (b.role === "admin" || b.role === "member") ? ["member_set", { group_id: gid, user_id: b.user_id, role: b.role }] : null;
    case "group_kick":
      return gid && isUuid(b.user_id) ? ["kick", { group_id: gid, user_id: b.user_id }] : null;
  }
  return null;
}

async function groupAction(admin: SupabaseClient, owner: string, b: Record<string, unknown>): Promise<Response> {
  const parsed = await groupArgs(b);
  if (!parsed) return BAD();
  const [action, args] = parsed;
  if (action === "push" && !(args.items as unknown[]).length) return json({ applied: 0, stale: [] });
  const { since, after, ...dbArgs } = args as Record<string, unknown>;
  const { data, error } = await admin.rpc("kongi_group", { p_uid: owner, p_action: action, p_args: dbArgs });
  if (error) {
    const m = /kg:([a-z_]+)/.exec(error.message || "");
    if (m) return groupFail(m[1]);
    throw error;
  }
  if (data?.error) return groupFail(String(data.error));   // 찾지 못함(틀린 시도는 DB 에 기록됨)
  if (action === "pull") {
    // 1단계 pull 과 같은 모양: 받은 것 중 마지막 시각이 다음 기준(없으면 받은 기준 그대로)
    const rows = (data.items ?? []) as { id: string; cipher: string | null; edited_at: number; deleted: boolean; updated_at: string }[];
    const last = rows.length ? rows[rows.length - 1].updated_at : null;
    return json({
      items: rows.map((r) => ({ id: r.id, cipher: r.cipher, edited_at: Number(r.edited_at), deleted: r.deleted })),
      more: !!data.more, cursor: last ?? after ?? since ?? null,
    });
  }
  return json(data);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "method_not_allowed", "요청이 올바르지 않아요.");
  const raw = await req.text();
  if (raw.length > MAX_BODY) return fail(413, "too_large", "한 번에 보내는 글이 너무 커요.");
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); } catch { return BAD(); }
  if (!b || typeof b !== "object") return BAD();
  const admin = adminClient();

  try {
    // ---- [쌤허브 연결]: 로그인 없이 시작하고 기다린다 ----
    if (b.action === "link_start") {
      const kind = cleanKind(b.kind);
      const since = new Date(Date.now() - 10 * 60_000).toISOString();
      const { count } = await admin.from("kongi_link").select("code_hash", { count: "exact", head: true }).gt("created_at", since);
      if ((count ?? 0) > 500) return fail(429, "busy", "연결 요청이 많아요. 잠시 후 다시 해 주세요.");
      const code = randomId(24), secret = randomId(24);
      const { error } = await admin.from("kongi_link").insert({
        code_hash: await sha256Hex(code), secret_hash: await sha256Hex(secret), name: cleanName(b.name, kind), kind,
        expires_at: new Date(Date.now() + LINK_MINUTES * 60_000).toISOString(),
      });
      if (error) throw error;
      return json({ code, secret, url: `${SITE()}/kongi-link.html?c=${code}`, expires_in: LINK_MINUTES * 60 });
    }
    if (b.action === "link_poll") {
      if (!isCode(b.code) || !isCode(b.secret)) return BAD();
      const l = await findLink(admin, b.code);
      if (!l || l.secret_hash !== await sha256Hex(b.secret)) return EXPIRED();
      if (Date.parse(l.expires_at) < Date.now()) { await admin.from("kongi_link").delete().eq("code_hash", l.code_hash); return EXPIRED(); }
      if (!l.owner) return json({ status: "waiting" });
      // 한 번만: 먼저 번호를 지우고(지운 쪽만 출입증을 받는다), 출입증을 만든다
      const { data: gone } = await admin.from("kongi_link").delete().eq("code_hash", l.code_hash).select("code_hash");
      if (!gone?.length) return EXPIRED();
      if (!(await isVerified(admin, l.owner))) return fail(403, "not_verified", "교사 인증을 마친 계정만 쓸 수 있어요.");
      const dev = await issueDevice(admin, l.owner, l.name, l.kind);
      if (!dev) return TOO_MANY_DEVICES();
      return json({ status: "approved", ...dev });
    }

    // ---- 로그인 화면(kongi-link.html)에서 ----
    if (b.action === "link_info" || b.action === "link_approve") {
      const user = await requireUser(req, admin);
      if (!user) return fail(401, "unauthorized", "로그인이 필요해요. 다시 로그인해 주세요.");
      if (!isCode(b.code)) return BAD();
      const l = await findLink(admin, b.code);
      if (!l || Date.parse(l.expires_at) < Date.now() || (l.owner && l.owner !== user.id)) return EXPIRED();
      if (b.action === "link_info") return json({ status: l.owner ? "approved" : "waiting", name: l.name, kind: l.kind });
      if (!(await isVerified(admin, user.id))) return fail(403, "not_verified", "교사 인증을 마친 계정만 연결할 수 있어요.");
      const { error } = await admin.from("kongi_link").update({ owner: user.id }).eq("code_hash", l.code_hash);
      if (error) throw error;
      return json({ status: "approved", name: l.name });
    }
    if (b.action === "device_register") {
      const user = await requireUser(req, admin);
      if (!user) return fail(401, "unauthorized", "로그인이 필요해요. 다시 로그인해 주세요.");
      if (!(await isVerified(admin, user.id))) return fail(403, "not_verified", "교사 인증을 마친 계정만 쓸 수 있어요.");
      const kind = cleanKind(b.kind);
      const dev = await issueDevice(admin, user.id, cleanName(b.name, kind), kind);
      return dev ? json(dev) : TOO_MANY_DEVICES();
    }

    // ---- 출입증 또는 로그인 ----
    const who = await caller(req, admin);
    if (who instanceof Response) return who;
    const { owner } = who;
    if (typeof b.action === "string" && b.action.startsWith("group_")) return await groupAction(admin, owner, b);

    switch (b.action) {
      case "status": {
        if (!who.deviceId) return json({ device: null });
        const { data } = await admin.from("kongi_devices").select("id,name,kind").eq("id", who.deviceId).single();
        return json({ device: data });
      }
      case "pull": {
        // since: 지난번에 다 받은 기준(30초 겹쳐 받음) · after: 앞 쪽(more)에 이어 받기(겹치지 않음)
        const after = isStamp(b.after) ? b.after : null;
        const since = after ? null : sinceOf(b.since);
        let q = admin.from("kongi_items").select("id,cipher,edited_at,deleted,updated_at").eq("owner", owner)
          .order("updated_at", { ascending: true }).limit(MAX_PULL);
        if (after) q = q.gt("updated_at", after);
        else if (since) q = q.gt("updated_at", since);
        const { data: rows, error } = await q;
        if (error) throw error;
        const items = (rows ?? []).map((r) => ({ id: r.id, cipher: r.cipher, edited_at: Number(r.edited_at), deleted: r.deleted }));
        const last = rows?.length ? rows[rows.length - 1].updated_at : null;
        const out: Record<string, unknown> = {
          items, more: (rows?.length ?? 0) >= MAX_PULL,
          // 다음 가져오기 기준: 받은 것 중 마지막 시각(없으면 받은 기준 그대로)
          cursor: last ?? after ?? (since ? b.since : null),
        };
        if (b.inbox === true) {
          const { data: inbox, error: iErr } = await admin.from("kongi_inbox").select("id,cipher,created_at").eq("owner", owner)
            .order("created_at", { ascending: true }).limit(MAX_INBOX);
          if (iErr) throw iErr;
          out.inbox = inbox ?? [];
        }
        return json(out);
      }
      case "push": {
        const items = checkPushItems(b.items);
        if (!items) return BAD();
        if (!items.length) return json({ applied: 0, stale: [] });
        const { data, error } = await admin.rpc("kongi_push", { p_owner: owner, p_items: items });
        if (error) {
          if (/kongi_items_limit/.test(error.message)) return fail(409, "too_many_items", "할 일이 너무 많아요(5000개). 지난 일을 정리해 주세요.");
          throw error;
        }
        return json(data);
      }
      case "inbox_put": {
        if (!isCipher(b.cipher, MAX_INBOX_CIPHER)) return BAD();
        const { count } = await admin.from("kongi_inbox").select("id", { count: "exact", head: true }).eq("owner", owner);
        if ((count ?? 0) >= MAX_INBOX) return fail(409, "inbox_full", `폰 메모함이 가득 찼어요(${MAX_INBOX}개). PC 콩이를 켜면 비워져요.`);
        const { data, error } = await admin.from("kongi_inbox").insert({ owner, cipher: b.cipher }).select("id,created_at").single();
        if (error) throw error;
        return json(data);
      }
      case "inbox_ack":
      case "inbox_status": {
        const ids = Array.isArray(b.ids) && b.ids.length <= MAX_INBOX && b.ids.every(isUuid) ? b.ids as string[] : null;
        if (!ids) return BAD();
        if (!ids.length) return json(b.action === "inbox_ack" ? { removed: 0 } : { waiting: [] });
        if (b.action === "inbox_ack") {
          const { data, error } = await admin.from("kongi_inbox").delete().eq("owner", owner).in("id", ids).select("id");
          if (error) throw error;
          return json({ removed: data?.length ?? 0 });
        }
        const { data, error } = await admin.from("kongi_inbox").select("id").eq("owner", owner).in("id", ids);
        if (error) throw error;
        return json({ waiting: (data ?? []).map((r) => r.id) });
      }
      case "devices": {
        const { data, error } = await admin.from("kongi_devices").select("id,name,kind,created_at,last_seen")
          .eq("owner", owner).is("revoked_at", null).order("created_at", { ascending: true });
        if (error) throw error;
        return json({ devices: (data ?? []).map((d) => ({ ...d, me: d.id === who.deviceId })) });
      }
      case "revoke": {
        if (!isUuid(b.device_id)) return BAD();
        const { data, error } = await admin.from("kongi_devices").delete().eq("owner", owner).eq("id", b.device_id).select("id");
        if (error) throw error;
        return json({ removed: data?.length ?? 0 });
      }
      case "items_clear": {
        const { error } = await admin.from("kongi_items").delete().eq("owner", owner);
        if (error) throw error;
        return json({ ok: true });
      }
      default:
        return BAD();
    }
  } catch (e) {
    console.error("kongi-sync:", (e as Error).message);
    return fail(500, "server_error", "잠시 문제가 생겼어요. 조금 뒤 다시 해 주세요.");
  }
});
