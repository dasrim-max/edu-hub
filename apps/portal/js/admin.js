// 관리자(관리자만 들어온다): 앱 등록 표(스타일 번호 포함, 새 행 추가, 한 번에 저장) + 교사 목록(정상 ↔ 정지).
// 앱 이름·설명은 관리자가 입력한 글이라 textContent/입력 값으로만 넣는다.
import { initHub } from "/shared/index.js";
import { CATEGORIES } from "/shared/config.js";
import { h } from "/shared/ui.js";
import { fillTopbar, iconColor, safeUrl, thumbEl } from "/js/lib.js";

const $ = (s, r = document) => r.querySelector(s);
const hub = await initHub({ admin: true });
fillTopbar(hub);

const STYLES = [["Q1", "퀴즈쇼"], ["Q2", "시험지"], ["Q3", "연습장"], ["Q4", "깔끔 모던"], ["Q5", "파스텔 노트"], ["B1", "스티커 메모"], ["B2", "칠판 아이디어"], ["B3", "코르크 게시판"], ["B4", "화이트보드 마커"], ["B5", "블루프린트"], ["B6", "종이 콜라주"], ["G1", "하늘 도트"], ["G2", "별밤"], ["G3", "정글 모험"], ["G4", "캔디 팝"], ["G5", "레트로 아케이드"], ["G6", "마법 학교"], ["G7", "우주 정거장"], ["G8", "바닷속"], ["G9", "운동회"]];
const COLORS = ["노랑", "민트", "분홍", "하늘", "보라", "주황", "연두", "장미", "모래", "물색"];

/* ───── 앱 등록 표 ───── */
let rows = [];      // { app(원래 값, 새 행은 null), el(입력 요소들), tr }
function rowFor(app) {
  const a = app || { slug: "", name: "", url: "", icon: "", shot: null, color: null, category: "learning", style_code: null, sort_order: (rows.at(-1)?.read().sort_order ?? 0) + 10, description: "", is_active: false, app_entry: false, show_activities: true };
  const isNew = !app;
  const colorNo = /^([1-9]|10)$/.test(String(a.color ?? "")) ? String(a.color) : "";
  const el = {
    slug: h("input", { class: "ss-input ss-w-90", value: a.slug, maxlength: 40, placeholder: "slug", readonly: !isNew, "aria-label": "slug" }),
    name: h("input", { class: "ss-input ss-w-100", value: a.name, maxlength: 40, placeholder: "이름", "aria-label": "이름" }),
    url: h("input", { class: "ss-input ss-w-140", value: a.url, maxlength: 200, placeholder: "/my-app/", "aria-label": "주소" }),
    icon: h("input", { class: "ss-input ss-w-60", value: a.icon || "", maxlength: 8, placeholder: "😀", "aria-label": "아이콘 이모지" }),
    shot: h("input", { class: "ss-input ss-w-190", value: a.shot || "", maxlength: 300, placeholder: "/my-app/shot.png", "aria-label": "첫 화면 사진 주소" }),
    color: h("select", { class: "ss-select ss-w-90", "aria-label": "색" }, new Option("자동", ""), ...COLORS.map((n, k) => new Option(n, String(k + 1)))),
    category: h("select", { class: "ss-select ss-w-120", "aria-label": "분류" }, ...CATEGORIES.map(([k, l]) => new Option(l, k))),
    style_code: h("select", { class: "ss-select ss-w-190", "aria-label": "스타일 번호" }, new Option("기본(쌤허브)", ""), ...STYLES.map(([k, n]) => new Option(`STYLE-${k} ${n}`, k))),
    sort_order: h("input", { class: "ss-input ss-w-60", value: a.sort_order ?? 0, inputmode: "numeric", "aria-label": "순서" }),
    description: h("input", { class: "ss-input ss-w-220", value: a.description || "", maxlength: 60, placeholder: "한 줄 설명", "aria-label": "설명" }),
    is_active: h("input", { type: "checkbox", "aria-label": "보임" }),
    app_entry: h("input", { type: "checkbox", "aria-label": "앱 전체 입장 가능" }),
    show_activities: h("input", { type: "checkbox", "aria-label": "활동 따로 보이기" }),
  };
  el.color.value = colorNo; el.category.value = a.category || "learning"; el.style_code.value = a.style_code || ""; el.is_active.checked = !!a.is_active; el.app_entry.checked = !!a.app_entry; el.show_activities.checked = a.show_activities !== false;
  const preview = h("span", { class: "ss-icon ss-icon--sm", "aria-hidden": "true" });
  const shotPrev = h("span", {});
  const read = () => ({
    slug: el.slug.value.trim().toLowerCase(), name: el.name.value.trim(), url: el.url.value.trim(),
    // 예전에 그림 주소로 넣은 아이콘은 고치지 않으면 그대로 둔다
    icon: el.icon.value.trim() || null, shot: el.shot.value.trim() || null, color: el.color.value || (isNew || colorNo ? null : a.color),
    category: el.category.value, style_code: el.style_code.value || null, sort_order: Number(el.sort_order.value) || 0,
    description: el.description.value.trim() || null, is_active: el.is_active.checked, app_entry: el.app_entry.checked, show_activities: el.show_activities.checked,
  });
  const paint = () => { const v = read(); preview.textContent = v.icon && !/^(\/|https:\/\/)/.test(v.icon) ? v.icon : (v.name || "?").slice(0, 1); preview.setAttribute("data-c", iconColor(v)); shotPrev.replaceChildren(thumbEl(v)); };
  paint();
  const tr = h("tr", { class: isNew ? "is-new" : null }, h("td", { class: "ss-cell-prev" }, preview, shotPrev),
    ...["slug", "name", "url", "icon", "shot", "color", "category", "style_code", "sort_order", "description"].map((k) => h("td", {}, el[k])),
    h("td", {}, h("label", { class: "ss-check" }, el.app_entry)),
    h("td", {}, h("label", { class: "ss-check" }, el.show_activities)),
    h("td", {}, h("label", { class: "ss-check" }, el.is_active)));
  const original = JSON.stringify(read());
  const r = { app, el, tr, read, isNew, dirty: () => isNew || JSON.stringify(read()) !== original };
  tr.addEventListener("input", () => { paint(); tr.classList.toggle("is-dirty", r.dirty()); });
  tr.addEventListener("change", () => { paint(); tr.classList.toggle("is-dirty", r.dirty()); });
  return r;
}
const check = (v) => !/^[a-z0-9][a-z0-9-]{0,39}$/.test(v.slug) ? `slug "${v.slug}": 영문 소문자·숫자·하이픈만 쓸 수 있어요.`
  : !v.name ? "이름을 모두 채워 주세요." : !v.icon ? `${v.name}: 아이콘(이모지)을 넣어 주세요.`
  : safeUrl(v.url) !== v.url ? `${v.name}: 주소는 /경로 또는 https:// 로 시작해야 해요.`
  : v.shot && safeUrl(v.shot) !== v.shot ? `${v.name}: 첫 화면 사진 주소는 /경로 또는 https:// 로 시작해야 해요.` : "";

async function loadApps() {
  const { data, error } = await hub.sb.from("apps").select("*").order("sort_order").order("name");
  if (error) { $("[data-apps]").replaceChildren(h("tr", {}, h("td", { colspan: 14 }, h("div", { class: "ss-alert ss-alert--error", text: "앱 목록을 불러오지 못했어요. 새로고침해 주세요." })))); return; }
  rows = data.map(rowFor);
  $("[data-apps]").replaceChildren(...rows.map((r) => r.tr));
}
$("[data-add-row]").addEventListener("click", () => {
  const r = rowFor(null); rows.push(r); $("[data-apps]").append(r.tr); r.el.slug.focus();
});
$("[data-save-apps]").addEventListener("click", async () => {
  const changed = rows.filter((r) => r.dirty());
  if (!changed.length) { SSUI.toast("바뀐 내용이 없어요"); return; }
  for (const r of changed) { const bad = check(r.read()); if (bad) { SSUI.toast(bad); return; } }
  const btn = $("[data-save-apps]"); btn.disabled = true;
  for (const r of changed) {
    const v = r.read();
    const res = r.isNew ? await hub.sb.from("apps").insert(v) : await hub.sb.from("apps").update((({ slug, ...rest }) => rest)(v)).eq("slug", r.app.slug);
    if (res.error) {
      btn.disabled = false;
      SSUI.toast(res.error.code === "23505" ? `slug "${v.slug}" 앱이 이미 있어요.` : `${v.name} 저장하지 못했어요: ${res.error.message}`);
      return;
    }
  }
  btn.disabled = false;
  SSUI.toast("저장했어요. 교사 홈 앱 목록에 바로 반영돼요");
  loadApps();
});

/* ───── 교사 목록: 정상 ↔ 정지(자기 자신·관리자·미인증은 바꿀 수 없음) ───── */
const VERIFIED_BY = { korea_code: "공무원 메일", goedu_code: "학교 메일", gokr_code: "공무원 메일", email_code: "메일" };
let teachers = [];
async function setStatus(t, next) {
  const { error } = await hub.sb.rpc("admin_set_teacher_status", { target: t.id, new_status: next });
  if (error) { SSUI.toast("바꾸지 못했어요. 다시 시도해 주세요."); return false; }
  t.teacher_status = next; renderTeachers(); return true;
}
function renderTeachers() {
  $("[data-teachers]").replaceChildren(...teachers.map((t) => {
    const me = t.id === hub.user.id, can = !me && t.role !== "admin" && t.teacher_status !== "unverified";
    const on = t.teacher_status === "verified";
    const badge = t.teacher_status === "unverified" ? h("span", { class: "ss-badge", text: "미인증" })
      : h("span", { class: `ss-badge ${on ? "ss-badge--on" : "ss-badge--off"}`, text: on ? "정상" : "정지" });
    const btn = can && h("button", { class: "ss-btn ss-btn--sm" + (on ? "" : " ss-btn--yellow"), type: "button", text: on ? "정지" : "정상으로", onclick: async () => {
      const next = on ? "suspended" : "verified", who = t.display_name || t.email || "이 교사";
      if (await setStatus(t, next)) SSUI.toast(`${who} 선생님을 ${on ? "정지했어요" : "정상으로 바꿨어요"}`, { action: "되돌리기", onAction: () => setStatus(t, on ? "verified" : "suspended") });
    } });
    return h("tr", {},
      h("td", { text: (t.display_name || "(이름 없음)") + (t.role === "admin" ? " · 관리자" : "") + (me ? " (나)" : "") }),
      h("td", { text: t.email || "-" }),
      h("td", { text: VERIFIED_BY[t.verified_by] || t.verified_by || "-" }),
      h("td", {}, badge, " ", btn || ""),
      h("td", { text: String(t.student_count) }),
      h("td", { text: new Date(t.created_at).toLocaleDateString("ko-KR") }));
  }));
  $("[data-teacher-count]").textContent = `총 ${teachers.length}명 · 정상 ${teachers.filter((t) => t.teacher_status === "verified").length}명`;
}
async function loadTeachers() {
  const { data, error } = await hub.sb.rpc("admin_list_teachers");
  if (error) { $("[data-teachers]").replaceChildren(h("tr", {}, h("td", { colspan: 6 }, h("div", { class: "ss-alert ss-alert--error", text: "교사 목록을 불러오지 못했어요. 새로고침해 주세요." })))); return; }
  teachers = data; renderTeachers();
}

await Promise.all([loadApps(), loadTeachers()]);
