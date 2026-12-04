// 교실 태블릿에 그 반 실명 표 넣기(/roster-in.html#<QR 글>). 로그인 없음, 서버를 부르지 않는다.
// QR 글은 주소의 # 뒤에만 있어 서버로 가지 않고, 읽자마자 주소에서 지운다(방문 기록에 남지 않게). 설계: docs/학생-가명-설계.md 11-1
import { h } from "/shared/ui.js";
import { loadingBox, ask } from "/shared/dialog.js";
import { decodeTabletPayload, loadTabletRoster, saveTabletClass, clearTabletRoster, tabletClasses, TABLET_QR_MINUTES } from "/shared/roster.js";

const $ = (s) => document.querySelector(s);
const go = (v) => document.querySelectorAll("[data-view]").forEach((el) => { el.hidden = el.dataset.view !== v; });
const lines = (el, arr) => el.replaceChildren(...arr.flatMap((t, i) => (i ? [h("br"), t] : [t])));
const fail = (title, text) => { lines($("[data-fail-title]"), title); $("[data-fail-text]").textContent = text; go("fail"); };

$("[data-loading]").replaceChildren(loadingBox());
const raw = location.hash.slice(1);
if (raw) history.replaceState(null, "", location.pathname);   // 명단이 담긴 주소를 바로 지운다

function showStatus() {
  const cls = tabletClasses();
  $("[data-status-text]").textContent = cls.length
    ? cls.map((c) => `${c.grade}학년 ${c.class_no}반 ${c.count}명`).join(", ") + "의 실명이 이 태블릿에 있어요."
    : "이 태블릿에는 실명 표가 없어요. 학생 화면에는 \"7번 · 파란고래\"처럼 보여요.";
  $("[data-clear]").hidden = cls.length === 0;
  go("status");
}

$("[data-clear]").addEventListener("click", async () => {
  if (!(await ask({ title: "이 태블릿의 실명을 지울까요?", text: "학생 화면에 친구 이름이 \"7번 · 파란고래\"처럼 보이게 돼요. 다시 넣으려면 선생님이 QR 을 띄워 주어야 해요.", ok: "지우기", danger: true, large: true }))) return;
  await clearTabletRoster();
  showStatus();
});
$("[data-close]").addEventListener("click", () => { window.close(); showStatus(); });

try {
  await loadTabletRoster();
  if (!raw) showStatus();
  else {
    let data;
    try { data = decodeTabletPayload(raw); }
    catch (e) {
      if (e.message === "expired") fail(["QR 시간이", "지났어요"], `QR 은 띄운 뒤 ${TABLET_QR_MINUTES}분 동안만 쓸 수 있어요. 선생님께 다시 띄워 달라고 하세요.`);
      else fail(["쌤허브 실명 QR 이", "아니에요"], "선생님 화면의 \"태블릿에 실명 넣기\" QR 을 찍어 주세요.");
      data = null;
    }
    if (data) {
      if (!data.rows.length) fail(["넣을 실명이", "없어요"], "선생님 학생 명단에 이 반 실명이 아직 없어요.");
      else if (!(await saveTabletClass(data))) fail(["이 태블릿에", "저장할 수 없어요"], "브라우저 저장이 막혀 있어요(사생활 보호 창 등). 일반 창에서 QR 을 다시 찍어 주세요.");
      else { lines($("[data-done-title]"), [`${data.grade}학년 ${data.class_no}반`, `실명 ${data.rows.length}명을 넣었어요`]); go("done"); }
    }
  }
} catch {
  fail(["이 태블릿에", "저장할 수 없어요"], "브라우저 저장이 막혀 있어요(사생활 보호 창 등). 일반 창에서 다시 열어 주세요.");
}
