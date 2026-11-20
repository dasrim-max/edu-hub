// 내 정보: 표시 이름, 담임 학년·반("담임 아님" 가능), 화면 색상 6가지, 홈 앱 목록 방식 3가지, 탈퇴.
// 화면 색상·홈 방식은 고르면 바로 적용되고 계정에 저장된다(저장은 공통 모듈 /shared/prefs.js 가 맡는다).
import { initHub, openInvite, deleteAccount } from "/shared/index.js";
import { fillTopbar, mountLiveStrip } from "/js/lib.js";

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
const syncClass = () => { cSel.disabled = gSel.value === ""; if (gSel.value === "") cSel.value = ""; };
gSel.addEventListener("change", () => { syncClass(); if (gSel.value && !cSel.value) cSel.value = "1"; });
syncClass();

$("#basic-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const g = gSel.value, c = cSel.value;
  if (g !== "" && c === "") { SSUI.toast("담임 반도 골라 주세요"); return; }
  const dn = $("#p-name").value.trim();
  const btn = $('#basic-form button[type="submit"]'); btn.disabled = true;
  const { error } = await hub.sb.from("profiles").update({
    display_name: dn || null, homeroom_grade: g === "" ? null : Number(g), homeroom_class: g === "" ? null : Number(c),
  }).eq("id", hub.user.id);
  btn.disabled = false;
  if (error) { SSUI.toast("저장하지 못했어요. 잠시 후 다시 시도해 주세요."); return; }
  hub.profile.display_name = dn || null;
  $("[data-user-name]").textContent = dn || "선생님";
  SSUI.toast("저장했어요");
});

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
