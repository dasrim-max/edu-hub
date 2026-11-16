// 설문(시험용) 학생 쪽: 질문 읽기·고르기. 학생은 DB를 직접 쓰지 못하므로 이 함수가 대신 쓴다.
//   action "get"  : 질문·보기·내가 고른 것
//   action "vote" : 고르기(다시 고르면 바뀐다)
import { json } from "../_shared/common.ts";
import { studentRequest } from "../_shared/student-app.ts";

Deno.serve(async (req: Request) => {
  const r = await studentRequest(req, "poll");
  if ("res" in r) return r.res;
  const { admin, s, b, content_id } = r;

  // 활동 주인이 이 학생의 교사인지 한 번 더 확인한다
  const { data: poll } = await admin.from("poll_polls").select("id, question, options")
    .eq("id", content_id).eq("teacher_id", s.teacher_id).maybeSingle();
  if (!poll) return json(req, { error: "not_found", message: "설문을 찾지 못했어요. 선생님께 확인해 주세요." }, 404);
  const options = poll.options as string[];

  if (b.action === "vote") {
    const choice = Number(b.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice >= options.length) return json(req, { error: "bad_choice" }, 400);
    const { error } = await admin.from("poll_votes")
      .upsert({ poll_id: poll.id, student_id: s.student_id, choice, updated_at: new Date().toISOString() });
    if (error) return json(req, { error: "server_error", message: "잠시 후 다시 해 주세요." }, 500);
    return json(req, { ok: true, choice });
  }
  if (b.action !== "get") return json(req, { error: "bad_request" }, 400);
  const { data: mine } = await admin.from("poll_votes").select("choice").eq("poll_id", poll.id).eq("student_id", s.student_id).maybeSingle();
  return json(req, { ok: true, question: poll.question, options, choice: mine?.choice ?? null });
});
