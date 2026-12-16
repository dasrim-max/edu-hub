// 내 정보: 표시 이름, 담임 학년·반("담임 아님" 가능), 소속 학교(나이스에서 찾기·별명 학교), 화면 색상 6가지, 홈 앱 목록 방식 4가지, 파일 사용량, 탈퇴.
// 화면 색상·홈 방식은 고르면 바로 적용되고 계정에 저장된다(저장은 공통 모듈 /shared/prefs.js 가 맡는다).
import { initHub, openInvite, deleteAccount, teacherSchool, ask, errorBox, emptyBox, loadingBox } from "/shared/index.js";
import { sanitizeNext } from "/shared/util.js";
import { fillTopbar, mountLiveStrip } from "/js/lib.js";
import { formatBytes, formatUsage, myFileUsage, usagePercent } from "/shared/files.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const hub = await initHub({});
fillTopbar(hub);
mountLiveStrip(hub, openInvite);

/* 기본 정보 */
const gSel = $("#p-grade"), cSel = $("#p-class");
gSel.append(new Option("담임 아님", ""));
for (let g = 1; g <= 6; g++) gSel.append(new Option(`${g}학년`, g));
cSel.append(new Option("-", ""));
for (let c = 1; c <= 30; c++) cSel.append(new Option(`${c}반`, c));
$("#p-name").value = hub.profile.display_name || "";
gSel.value = hub.profile.homeroom_grade ?? "";
cSel.value = hub.profile.homeroom_class ?? "";
const nick = $("#p-nick"), nickOnly = $("#p-nick-only");
const NICK_RE = /^[가-힣A-Za-z0-9]([가-힣A-Za-z0-9 ]{0,8}[가-힣A-Za-z0-9])?$/;   // DB 검사와 같은 규칙(_shared/school.ts)
let nickReady = false;   // 우리 반 별명 칸(DB 변경 전이면 칸을 숨긴다)
(async () => {
  const { data, error } = await hub.sb.from("profiles").select("homeroom_nickname, homeroom_nick_only").eq("id", hub.user.id).maybeSingle();
  if (error) return;
  nickReady = true; nick.value = data?.homeroom_nickname || ""; nickOnly.checked = !!data?.homeroom_nick_only; $("[data-nick-field]").hidden = false; syncClass();
})();
const syncClass = () => {
  cSel.disabled = gSel.value === ""; if (gSel.value === "") cSel.value = "";
  nick.disabled = gSel.value === "";
  nickOnly.disabled = gSel.value === "" || !nick.value.trim();   // 별명이 있을 때만 켤 수 있음
};
nick.addEventListener("input", () => syncClass());
gSel.addEventListener("change", () => { syncClass(); if (gSel.value && !cSel.value) cSel.value = "1"; });
syncClass();

$("#basic-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const g = gSel.value, c = cSel.value;
  if (g !== "" && c === "") { SSUI.toast("담임 반도 골라 주세요"); return; }
  const dn = $("#p-name").value.trim();
  const nk = g === "" ? "" : nick.value.replace(/\s+/g, " ").trim();
  if (nickReady && nk && !NICK_RE.test(nk)) { SSUI.toast("우리 반 별명은 한글·영문·숫자 10글자까지 적어 주세요"); nick.focus(); return; }
  const btn = $('#basic-form button[type="submit"]'); btn.disabled = true;
  const { error } = await hub.sb.from("profiles").update({
    display_name: dn || null, homeroom_grade: g === "" ? null : Number(g), homeroom_class: g === "" ? null : Number(c),
  }).eq("id", hub.user.id);
  let nkErr = null;
  if (!error && nickReady) ({ error: nkErr } = await hub.sb.from("profiles").update({ homeroom_nickname: nk || null, homeroom_nick_only: !!nk && nickOnly.checked }).eq("id", hub.user.id));
  btn.disabled = false;
  if (error || nkErr) { SSUI.toast("저장하지 못했어요. 잠시 후 다시 시도해 주세요."); return; }
  nick.value = nk; if (!nk) nickOnly.checked = false; syncClass();
  hub.profile.display_name = dn || null;
  $("[data-user-name]").textContent = dn || "선생님";
  SSUI.toast("저장했어요");
});

/* 소속 학교: 서버 함수 teacher-school. 학교는 나이스에서 찾아 고르고(직접 적지 않음), 별명 학교는 선택 */
(() => {
  const el = (n) => $(`[data-${n}]`);
  const findForm = el("school-find"), q = $("#school-q"), results = el("school-results");
  let cur = { school: null, alias: null };

  // 교사 인증 직후(?welcome=school): 안내 + 건너뛰기(원래 가려던 곳)
  const sp = new URLSearchParams(location.search);
  if (sp.get("welcome") === "school") {
    el("school-welcome").hidden = false;
    el("school-skip").href = sanitizeNext(sp.get("next"), "/home.html");
  }

  const call = async (body) => {
    let r;
    try { r = await teacherSchool(body); } catch { r = { status: 0, data: {} }; }
    if (r.status !== 200) throw new Error(r.data?.message || "연결이 불안정해요. 잠시 후 다시 해 주세요.");
    return r.data;
  };
  const note = (text, cls = "ss-hint") => { const p = document.createElement("p"); p.className = cls; p.textContent = text; return p; };

  function render(d) {
    cur = d;
    const s = d.school;
    el("school-name").textContent = s ? s.name : "학교 미등록";
    el("school-region").textContent = s ? (s.region || "") : "아직 소속 학교를 등록하지 않았어요.";
    el("school-change").hidden = !s; el("school-clear").hidden = !s;
    findForm.hidden = !!s; el("school-cancel").hidden = true;
    results.replaceChildren();
    el("alias-box").hidden = !s;
    el("alias-choices").replaceChildren();
    if (s) {
      el("alias-now").textContent = d.alias ? d.alias.alias : "별명 없음 · 다른 학교에도 진짜 이름이 보여요";
      el("alias-who").textContent = d.alias ? (d.alias.mine ? "내가 정한 별명이에요" : "같은 학교 선생님이 정한 별명이에요") : "";
      el("alias-pick").textContent = d.alias ? "별명 바꾸기" : "별명 고르기";
      el("alias-clear").hidden = !d.alias;
    }
  }

  async function load() {
    el("school-loading").hidden = false; el("school-error").hidden = true; el("school-body").hidden = true;
    try { render(await call({ action: "get" })); el("school-body").hidden = false; }
    catch (e) {
      el("school-error").replaceChildren(errorBox(e.message, load)); el("school-error").hidden = false;
    } finally { el("school-loading").hidden = true; }
  }

  findForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = q.value.trim();
    if (text.length < 2) { results.replaceChildren(note("학교 이름을 두 글자 이상 적어 주세요.")); return; }
    const btn = findForm.querySelector('button[type="submit"]'); btn.disabled = true;
    results.replaceChildren(loadingBox("학교를 찾는 중이에요"));
    try {
      const d = await call({ action: "search", q: text });
      if (!d.schools.length) { results.replaceChildren(emptyBox("찾는 학교가 없어요", "학교 이름을 줄여서(예: \"다솔초\" → \"다솔\") 다시 찾아 보세요.")); return; }
      const rows = d.schools.map((s) => {
        const row = document.createElement("div"); row.className = "ss-row";
        const t = document.createElement("div"); t.className = "ss-row__text";
        const b = document.createElement("b"); b.textContent = s.name;
        const sm = document.createElement("small"); sm.textContent = [s.region, s.kind, s.address].filter(Boolean).join(" · ");
        t.append(b, sm);
        const pick = document.createElement("button"); pick.type = "button"; pick.className = "ss-btn ss-btn--main ss-btn--sm"; pick.textContent = "이 학교";
        pick.addEventListener("click", async () => {
          pick.disabled = true;
          try { render(await call({ action: "set", code: s.code })); q.value = ""; SSUI.toast(`소속 학교를 ${s.name}(으)로 등록했어요`); }
          catch (err) { SSUI.toast(err.message); pick.disabled = false; }
        });
        row.append(t, pick); return row;
      });
      results.replaceChildren(...rows);
      if (d.limited) results.append(note("지금은 5개까지만 보여요. 찾는 학교가 없으면 이름을 더 자세히 적어 주세요."));
    } catch (err) { results.replaceChildren(errorBox(err.message, () => findForm.requestSubmit())); }
    finally { btn.disabled = false; }
  });

  el("school-change").addEventListener("click", () => {
    findForm.hidden = false; el("school-cancel").hidden = false; q.focus();
  });
  el("school-cancel").addEventListener("click", () => render(cur));
  el("school-clear").addEventListener("click", async () => {
    if (!await ask({ title: "소속 학교를 지울까요?", text: "학교 단위 순위가 있는 앱에서 \"학교 미등록\"으로 보여요. 언제든 다시 등록할 수 있어요.", ok: "지우기", danger: true })) return;
    try { render(await call({ action: "clear" })); SSUI.toast("소속 학교를 지웠어요"); } catch (err) { SSUI.toast(err.message); }
  });

  el("alias-pick").addEventListener("click", async () => {
    const box = el("alias-choices");
    box.replaceChildren(loadingBox("별명을 고르는 중이에요"));
    try {
      const d = await call({ action: "alias_suggest" });
      if (!d.choices.length) { box.replaceChildren(emptyBox("지금은 고를 수 있는 별명이 없어요")); return; }
      box.replaceChildren(...d.choices.map((a) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "ss-btn ss-btn--sm"; b.textContent = a;
        b.addEventListener("click", async () => {
          try { render(await call({ action: "alias_set", alias: a })); SSUI.toast(`다른 학교에는 "${a}"(으)로 보여요`); }
          catch (err) { SSUI.toast(err.message); }
        });
        return b;
      }), (() => { const more = document.createElement("button"); more.type = "button"; more.className = "ss-btn ss-btn--ghost ss-btn--sm"; more.textContent = "다른 별명 보기"; more.addEventListener("click", () => el("alias-pick").click()); return more; })());
    } catch (err) { box.replaceChildren(errorBox(err.message, () => el("alias-pick").click())); }
  });
  el("alias-clear").addEventListener("click", async () => {
    if (!await ask({ title: "별명을 끌까요?", text: "다른 학교 화면에 진짜 학교 이름이 보여요. 같은 학교 선생님 모두에게 적용돼요.", ok: "별명 끄기" })) return;
    try { render(await call({ action: "alias_clear" })); SSUI.toast("별명을 껐어요"); } catch (err) { SSUI.toast(err.message); }
  });

  load();
})();

/* 화면 색상: 고르면 바로 적용 + 계정에 저장 */
const syncPal = () => $$('input[name="pal"]').forEach((r) => { r.checked = r.value === SSTheme.get(); });
$$('input[name="pal"]').forEach((r) => r.addEventListener("change", () => {
  if (!r.checked) return;
  SSTheme.set(r.value);
  SSUI.toast("화면 색상을 바꿨어요");
}));
document.addEventListener("ss:palette", syncPal);
syncPal();

/* 홈 화면 앱 목록 방식 */
const HOME_NAMES = { quick: "빠른 시작 + 순위 목록", tiles: "분류 탭 + 카드 격자", shelf: "분류별 선반", catalog: "분류 목록 + 앱 진열" };
const syncHome = () => $$('input[name="home"]').forEach((r) => { r.checked = r.value === SSTheme.getHome(); });
$$('input[name="home"]').forEach((r) => r.addEventListener("change", () => {
  if (!r.checked) return;
  SSTheme.setHome(r.value);
  SSUI.toast(`홈 앱 목록을 "${HOME_NAMES[r.value]}" 방식으로 바꿨어요`);
}));
document.addEventListener("ss:home", syncHome);
syncHome();

/* 파일 사용량: 전체 / 한도 막대 + 앱별 합계 */
(async () => {
  const show = (sel, on) => { $(sel).hidden = !on; };
  try {
    const [u, appsR] = await Promise.all([myFileUsage(hub), hub.sb.from("apps").select("slug,name")]);
    const names = new Map((appsR.data || []).map((a) => [a.slug, a.name]));
    const pct = usagePercent(u.total, u.quota);
    $("[data-files-total]").textContent = formatUsage(u.total, u.quota);
    $("[data-files-left]").textContent = pct >= 100 ? "가득 찼어요" : `${pct}% 사용 · ${formatBytes(Math.max(0, u.quota - u.total))} 남았어요`;
    const meter = $("[data-files-meter]");
    meter.value = pct;
    meter.setAttribute("aria-valuetext", `${formatBytes(u.total)} 사용, 한도 ${formatBytes(u.quota)}`);
    $("[data-files-apps]").replaceChildren(...u.apps.map((a) => {
      const li = document.createElement("li");
      const n = document.createElement("span"); n.textContent = names.get(a.app_slug) || a.app_slug;
      const v = document.createElement("span"); v.textContent = `${formatBytes(a.bytes)} · ${a.files}개`;
      li.append(n, v); return li;
    }));
    show("[data-files-empty]", !u.apps.length);
    show("[data-files-body]", true);
  } catch (e) {
    const box = $("[data-files-error]");
    box.textContent = e?.message || "파일 사용량을 불러오지 못했어요. 새로고침해 주세요.";
    show("[data-files-error]", true);
  } finally {
    show("[data-files-loading]", false);
  }
})();

/* 탈퇴: 확인 체크 → 버튼 → 마지막 확인 창 */
const ok = $("#leave-ok"), btn = $("#leave-btn");
ok.addEventListener("change", () => { btn.disabled = !ok.checked; btn.classList.toggle("ss-btn--danger", ok.checked); });
btn.addEventListener("click", () => { $("[data-leave-error]").hidden = true; SSUI.openModal($("#leave-confirm")); });
$("#leave-go").addEventListener("click", async () => {
  const go = $("#leave-go"); go.disabled = true;
  let r;
  try { r = await deleteAccount(); } catch { r = { data: {} }; }
  go.disabled = false;
  if (!r.data.ok) { const e = $("[data-leave-error]"); e.textContent = r.data.message || "탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요."; e.hidden = false; return; }
  try { await hub.sb.auth.signOut(); } catch { /* 이미 지워진 계정 */ }
  location.replace("/");
});
