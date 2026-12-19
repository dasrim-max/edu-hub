// 학생 세션 확인·연장·로그아웃.
//   action "check"  : 세션이 유효한지. app_slug·content_id를 주면 같은 교사의 사용 가능한 링크가 있는 활동인지도 확인(그때 앱 스타일 번호 app_style 도 돌려준다)
//   action "touch"  : 남은 시간이 10분 미만이면 20분으로 연장(최대 4시간)
//   action "logout" : 세션 삭제
//   action "flow_state" : 수업 흐름(flow_id)에서 지금 보여 줄 단계. 교사가 전환하면 switch_no가 달라진다. 진행 중이 아니면 step 없음
// 학급으로 입장한 세션(kind "class")은 학생을 모른다: check 는 { kind: "class", id: null, grade, class_no, label: "3학년 2반" } 을 돌려주고,
// "학급으로 입장 허용"을 켜지 않은 앱에는 들어갈 수 없다(class_not_allowed).
// 별명으로 입장한 학생(임시 학생, 번호 없음)은 학생 세션 그대로이고 "별명으로 입장 허용"을 켠 앱에만 들어간다(nick_not_allowed).
import { adminClient, hmacKey, json, preflight } from "../_shared/common.ts";
import { contentAllowed, entryBlocked, findSession, isSlug, isUuid, touchSession } from "../_shared/student-session.ts";
import { CLASS_NOT_ALLOWED, NICK_NOT_ALLOWED } from "../_shared/student-app.ts";
import { classLabel, isSessionToken, tokenHash } from "../_shared/student.ts";
import { studentLabel } from "../_shared/pseudonym.ts";
import { gateOf, quotaBody, quotaStatus } from "../_shared/quota.ts";

const NOT_ALLOWED = { error: "not_allowed", message: "이 활동은 지금 참여할 수 없어요. 선생님께 확인해 주세요." };

Deno.serve(async (req: Request) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(req, { error: "bad_request" }, 400); }
  const action = b?.action;
  if (action !== "check" && action !== "touch" && action !== "logout" && action !== "flow_state") return json(req, { error: "bad_request" }, 400);

  const admin = adminClient();
  const key = await hmacKey();

  if (action === "logout") {
    if (isSessionToken(b.session_token)) {
      await admin.from("student_sessions").delete().eq("token_hash", await tokenHash(key, b.session_token));
    }
    return json(req, { ok: true });
  }

  const s = await findSession(admin, key, b.session_token);
  if (!s) return json(req, { error: "session_expired", message: "입장 시간이 끝났어요. 다시 들어와 주세요." }, 401);

  if (action === "touch") {
    const expires_at = await touchSession(admin, s);
    return json(req, { ok: true, expires_at });
  }

  if (action === "flow_state") {
    if (!isUuid(b.flow_id)) return json(req, { error: "bad_request" }, 400);
    const { data: flow } = await admin.from("lesson_flows").select("id, title, current_step, switch_no, channel_key, is_live")
      .eq("id", b.flow_id).eq("teacher_id", s.teacher_id).maybeSingle();
    if (!flow || !(await contentAllowed(admin, s, "flow", flow.id))) return json(req, NOT_ALLOWED, 403);
    const { data: steps } = await admin.from("lesson_flow_steps").select("position, app_slug, content_id, title")
      .eq("flow_id", flow.id).order("position");
    const list = steps ?? [];
    const step = list.find((x) => x.position === flow.current_step) ?? list[0] ?? null;
    let url: string | null = null;
    // 학급 세션·별명 학생: 그 입장을 허락하지 않은 앱 단계는 열지 않는다(학생 화면은 "학급으로는/별명으로는 참여할 수 없어요")
    const blockedBy = step ? await entryBlocked(admin, s, step.app_slug) : null;
    const class_blocked = blockedBy === "class", nick_blocked = blockedBy === "nick";
    if (step && !blockedBy) {
      const { data: app } = await admin.from("apps").select("url").eq("slug", step.app_slug).maybeSingle();
      // 틀 안에서는 같은 사이트 안 경로만 연다
      if (typeof app?.url === "string" && /^\/(?![\/\\])/.test(app.url)) url = app.url;
    }
    return json(req, {
      ok: true, title: flow.title, switch_no: flow.switch_no, channel_key: flow.channel_key, live: flow.is_live === true, class_blocked, nick_blocked,
      // 진행 중이 아니면 활동을 주지 않는다(학생 화면은 "수업이 끝났어요"를 보여 준다)
      step: flow.is_live && step && url ? { app_slug: step.app_slug, content_id: step.content_id, title: step.title, url } : null,
    });
  }

  // check
  let app_style: string | null = null;
  if (b.app_slug != null || b.content_id != null) {
    if (!isSlug(b.app_slug) || !isUuid(b.content_id)) return json(req, { error: "bad_request" }, 400);
    const blocked = await entryBlocked(admin, s, b.app_slug);
    if (blocked) return json(req, blocked === "class" ? CLASS_NOT_ALLOWED : NICK_NOT_ALLOWED, 403);
    if (!(await contentAllowed(admin, s, b.app_slug, b.content_id))) return json(req, NOT_ALLOWED, 403);
    // 관리자 앱 등록 표의 스타일 번호(학생 화면에 data-app-style 로 들어간다)
    const { data: app } = await admin.from("apps").select("style_code").eq("slug", b.app_slug).maybeSingle();
    app_style = app?.style_code ?? null;
    // 앱 사용량 한도: 이번 달 한도를 다 썼거나 멈춘 앱이면 들어갈 때부터 안내(세지는 않음)
    const g = await gateOf(admin, b.app_slug, s.teacher_id);
    if (g.state !== "ok") return json(req, { ...quotaBody(g.state, g.reopen), app_style }, quotaStatus(g.state));
  }
  if (s.kind === "class") {
    // 학급 세션: 학생을 모른다(번호·별명 없음)
    const student = { kind: "class", id: null, grade: s.grade, class_no: s.class_no, number: null, nickname: null, label: classLabel(s) };
    return json(req, { ok: true, student, expires_at: s.expires_at, app_style });
  }
  // 학생에게는 학생 id·학년·반·번호·별명·이름표만(실명은 서버에 없음)
  const st = s.student;
  // nick: 별명으로 입장한 임시 학생(번호 없음, 수업이 끝나면 지워짐)
  const student = { kind: "student", id: s.student_id, grade: st.grade, class_no: st.class_no, number: st.number, nickname: st.nickname, label: studentLabel(st), nick: !!s.nick_link };
  return json(req, { ok: true, student, expires_at: s.expires_at, app_style });
});
