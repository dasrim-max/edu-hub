// 보드(시험용) 학생 쪽: 글 목록 읽기·글 붙이기.
//   action "list" : 보드 제목과 글 목록(작성자 이름 포함, 내 글 표시)
//   action "post" : 글 붙이기(300자, 학생 한 명당 보드 하나에 20개까지)
import { json } from "../_shared/common.ts";
import { studentRequest } from "../_shared/student-app.ts";

const MAX_POSTS_PER_STUDENT = 20;

Deno.serve(async (req: Request) => {
  const r = await studentRequest(req, "padlet");
  if ("res" in r) return r.res;
  const { admin, s, b, content_id } = r;

  const { data: board } = await admin.from("padlet_boards").select("id, title")
    .eq("id", content_id).eq("teacher_id", s.teacher_id).maybeSingle();
  if (!board) return json(req, { error: "not_found", message: "보드를 찾지 못했어요. 선생님께 확인해 주세요." }, 404);

  if (b.action === "post") {
    const body = String(b.body ?? "").normalize("NFC").trim();
    if (body.length < 1 || body.length > 300) return json(req, { error: "bad_body", message: "글은 1~300자로 써 주세요." }, 400);
    const { count } = await admin.from("padlet_posts").select("id", { count: "exact", head: true })
      .eq("board_id", board.id).eq("student_id", s.student_id);
    if ((count ?? 0) >= MAX_POSTS_PER_STUDENT) return json(req, { error: "too_many", message: "이 보드에는 더 붙일 수 없어요." }, 429);
    const { error } = await admin.from("padlet_posts")
      .insert({ board_id: board.id, student_id: s.student_id, author_name: s.student.name, body });
    if (error) return json(req, { error: "server_error", message: "잠시 후 다시 해 주세요." }, 500);
  } else if (b.action !== "list") return json(req, { error: "bad_request" }, 400);

  const { data: posts } = await admin.from("padlet_posts").select("id, student_id, author_name, body, created_at")
    .eq("board_id", board.id).order("created_at").limit(500);
  return json(req, {
    ok: true, title: board.title,
    posts: (posts ?? []).map((p) => ({ id: p.id, author: p.author_name, body: p.body, created_at: p.created_at, mine: p.student_id === s.student_id })),
  });
});
