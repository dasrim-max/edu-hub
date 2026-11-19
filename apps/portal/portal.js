// 포털 첫 화면·교사 홈. 로그인 상태에 따라 한 파일(index.html)이 두 화면 중 하나를 그린다.
//   로그인 전  → 첫 화면: 교사 카카오 로그인 + 학생 참여 코드 입장
//   교사 인증됨 → 교사 홈: 최근 사용한 앱, 분류 탭·검색이 있는 앱 아이콘 격자, "내가 만든 활동"(분류 → 앱 2단계 필터)
// 모든 사용자 입력·DB 값은 textContent로만 넣는다(innerHTML 사용 안 함).
import { getAuthState, signInWithKakao, initHub } from "/shared/index.js";
import { CATEGORIES, PATHS } from "/shared/config.js";
import { h } from "/shared/ui.js";
import { normJoinCode } from "/shared/util.js";
import { iconEl, safeUrl, timeAgo, appLaunchUrl, openAppWindow } from "/portal-lib.js";

const $ = (id) => document.getElementById(id);

/* ───────── 첫 화면(로그인 전) ───────── */
function renderLanding(reason) {
  $("landing").hidden = false;
  if (reason === "idle") say("오래 사용하지 않아 로그아웃되었습니다. 다시 로그인해 주세요.");
  $("kakao").onclick = () => {
    $("kakao").disabled = true;
    signInWithKakao(PATHS.home).catch(() => { $("kakao").disabled = false; say("로그인을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요."); });
  };
  $("codeForm").onsubmit = (e) => {
    e.preventDefault();
    const code = normJoinCode($("code").value);
    if (!code) { say("선생님이 알려 준 6글자 참여 코드를 확인해 주세요."); return; }
    location.href = `${PATHS.join}#c=${code}`;   // 코드는 주소의 # 뒤에 실려 서버 기록에 남지 않는다
  };
}
const say = (t, ok) => { const m = $("msg"); m.textContent = t || ""; m.classList.toggle("ok", !!ok); };

/* ───────── 교사 홈 ───────── */
async function renderHome() {
  const hub = await initHub({ topbar: "#bar" });
  $("home").hidden = false;
  $("who").textContent = `${hub.profile.display_name || "선생님"} 선생님`;

  let [{ data: apps = [], error: e1 }, { data: acts = [], error: e2 }, { data: flows = [], error: e3 }] = await Promise.all([
    hub.sb.from("apps").select("slug,name,url,icon,color,description,category,sort_order,is_active").order("sort_order").order("name"),
    hub.sb.from("activity_index").select("app_slug,content_id,title,url,last_used_at").order("last_used_at", { ascending: false }).limit(300),
    hub.sb.from("lesson_flows").select("id,title,updated_at,is_live,current_step,channel_key,lesson_flow_steps(position,app_slug,title)").order("updated_at", { ascending: false }).limit(50),
  ]);
  if (e1 || e2) { $("appsGrid").replaceChildren(h("p", { class: "empty", text: "목록을 불러오지 못했습니다. 새로고침해 주세요." })); return; }
  const bySlug = new Map(apps.map((a) => [a.slug, a]));   // 활동 목록용(숨긴 앱의 활동도 열 수 있게)
  const actByKey = new Map(acts.map((a) => [`${a.app_slug}:${a.content_id}`, a]));
  drawFlows(e3 ? null : flows, bySlug, hub, actByKey);
  apps = apps.filter((a) => a.is_active && a.slug !== "flow"); // 격자·최근 앱에는 보이는 앱만. 수업 흐름은 위 칸이 입구라 타일로 두지 않는다

  /* 최근 사용한 앱: 활동 기록에서 앱별 최신 1건 → 최대 8개 */
  const active = new Set(apps.map((a) => a.slug));
  const recentSlugs = [...new Set(acts.map((a) => a.app_slug))].filter((s) => active.has(s)).slice(0, 8);
  if (recentSlugs.length) {
    $("recent").hidden = false;
    $("recentGrid").replaceChildren(...recentSlugs.map((s) => tile(bySlug.get(s))));
  }

  /* 분류 탭 + 검색 + 아이콘 격자 */
  const present = CATEGORIES.filter(([k]) => apps.some((a) => a.category === k));
  let cat = "all", query = "";
  const tabs = $("tabs");
  const mkTab = (key, label) => h("button", { class: "tab", type: "button", role: "tab", "data-key": key, "aria-selected": String(key === cat), text: label,
    onclick: () => { cat = key; for (const t of tabs.children) t.setAttribute("aria-selected", String(t.dataset.key === key)); drawGrid(); } });
  tabs.replaceChildren(mkTab("all", "전체"), ...present.map(([k, l]) => mkTab(k, l)));
  $("search").oninput = (e) => { query = e.target.value.trim().toLowerCase(); drawGrid(); };
  function drawGrid() {
    const list = apps.filter((a) => (cat === "all" || a.category === cat) &&
      (!query || a.name.toLowerCase().includes(query) || (a.description || "").toLowerCase().includes(query)));
    $("appsGrid").replaceChildren(...(list.length ? list.map(tile)
      : [h("p", { class: "empty", text: apps.length ? "조건에 맞는 앱이 없어요." : "등록된 앱이 아직 없어요. 관리자가 앱을 등록하면 여기에 나타납니다." })]));
  }
  drawGrid();
  function tile(app) {
    return h("a", { class: "tile", href: safeUrl(app.url), target: "_blank", rel: "noopener", title: app.description || app.name },
      iconEl(app), h("span", { class: "name", text: app.name }),
      app.description && h("span", { class: "desc", text: app.description }));
  }

  /* 내가 만든 활동: 분류 → 앱 2단계 필터. 기본값은 가장 최근 활동이 있는 앱 */
  const actApps = [...new Set(acts.map((a) => a.app_slug))].map((s) => bySlug.get(s)).filter(Boolean);
  const catSel = $("fCat"), appSel = $("fApp"), ul = $("actList");
  if (!acts.length) { ul.replaceChildren(h("li", { class: "empty", text: "아직 만든 활동이 없어요. 앱에서 활동(보드·문제·설문 등)을 만들면 여기에 모입니다." })); $("filters").hidden = true; return; }
  const actCats = CATEGORIES.filter(([k]) => actApps.some((a) => a.category === k));
  const first = actApps[0];
  catSel.replaceChildren(new Option("전체 분류", "all"), ...actCats.map(([k, l]) => new Option(l, k)));
  catSel.value = first?.category || "all";
  function fillApps(selected = "all") {
    const list = actApps.filter((a) => catSel.value === "all" || a.category === catSel.value);
    appSel.replaceChildren(new Option("모든 앱", "all"), ...list.map((a) => new Option(a.name, a.slug)));
    appSel.value = list.some((a) => a.slug === selected) ? selected : "all";
  }
  function drawActs() {
    const list = acts.filter((a) => {
      const app = bySlug.get(a.app_slug);
      return app && (catSel.value === "all" || app.category === catSel.value) && (appSel.value === "all" || a.app_slug === appSel.value);
    });
    ul.replaceChildren(...(list.length ? list.map((a) => {
      const app = bySlug.get(a.app_slug);
      return h("li", {}, h("a", { href: safeUrl(a.url), target: "_blank", rel: "noopener" },
        iconEl(app, "mini"),
        h("span", { class: "t" }, h("b", { text: a.title }), h("small", { text: `${app.name} · ${timeAgo(a.last_used_at)}` }))));
    }) : [h("li", { class: "empty", text: "이 조건의 활동이 없어요." })]));
  }
  catSel.onchange = () => { fillApps(); drawActs(); };
  appSel.onchange = drawActs;
  fillApps(first?.slug); drawActs();
}

/* 내 수업 흐름: 홈에서 바로 전환·QR·종료까지 한다(따로 수업 화면을 거치지 않는다).
   아이콘을 누르면 학생 화면을 그 활동으로 바꾸고(진행 중이 아니면 수업을 시작하면서) 앱을 별도 창에 연다.
   앱 창을 닫으면 그 앱은 끝, "수업 종료"를 누르면 수업이 끝난다. */
function drawFlows(flows, bySlug, hub, actByKey) {
  const ul = $("flowList");
  if (!flows) { ul.replaceChildren(h("li", { class: "empty", text: "수업 흐름을 불러오지 못했습니다. 새로고침해 주세요." })); return; }
  if (!flows.length) { ul.replaceChildren(h("li", { class: "empty", text: "수업에 쓸 활동을 순서대로 이어 두면, 학생은 QR 한 번으로 들어와 선생님이 전환하는 대로 따라옵니다." })); return; }
  // 전환 신호 채널(수업 흐름마다 하나). 신호는 "바뀌었다"는 알림일 뿐, 실제 상태는 DB에 있다
  const channels = new Map();
  const notify = (f, no) => {
    let ch = channels.get(f.id);
    if (!ch) { ch = hub.sb.channel(`flow-${f.channel_key}`); ch.subscribe(); channels.set(f.id, ch); }
    ch.send({ type: "broadcast", event: "switch", payload: { no } }).catch(() => {});
  };
  const draw = () => ul.replaceChildren(...flows.map((f) => {
    const steps = [...(f.lesson_flow_steps || [])].sort((a, b) => a.position - b.position);
    const icons = h("span", { class: "steps", role: "group", "aria-label": "활동으로 전환" },
      steps.map((st) => h("button", { class: "step" + (f.is_live && st.position === f.current_step ? " now" : ""), type: "button",
        title: `${st.title} · ${f.is_live ? "학생 화면을 이 활동으로 바꾸고 앱을 엽니다" : "이 활동부터 수업을 시작합니다"}`,
        onclick: async (e) => {
          // 창 열기는 누른 직후에만 허용되므로 먼저 열고, 그다음 학생 화면을 전환한다
          const w = openAppWindow(appLaunchUrl(bySlug.get(st.app_slug), actByKey.get(`${st.app_slug}:${st.content_id}`)));
          if (!w) alert("브라우저가 새 창을 막았습니다. 주소창 오른쪽의 팝업 차단 표시를 눌러 허용해 주세요.");
          const r = await hub.sb.rpc("lesson_flow_switch", { p_flow_id: f.id, p_position: st.position });
          if (r.error) return alert("학생 화면을 바꾸지 못했습니다. 다시 눌러 주세요.");
          notify(f, r.data);
          f.is_live = true; f.current_step = st.position; draw();
        } },
        iconEl(bySlug.get(st.app_slug) || { slug: st.app_slug, name: st.app_slug }, "mini"))));
    return h("li", { class: f.is_live ? "live" : null },
      h("span", { class: "t" }, h("b", {}, f.title, f.is_live && h("span", { class: "badge", text: "진행 중" })),
        h("small", { text: `활동 ${steps.length}개 · ${timeAgo(f.updated_at)}` })),
      icons,
      // 학생은 이 QR 하나로 들어와 수업 흐름의 모든 활동을 이어 쓴다
      h("button", { class: "btn small ghost", type: "button", text: "QR", title: "학생 초대 QR", onclick: () => hub.openInvite({ appSlug: "flow", contentId: f.id, title: `${f.title} · QR 하나로 수업 흐름의 모든 활동에 입장합니다` }) }),
      f.is_live
        ? h("button", { class: "btn small ghost end", type: "button", text: "수업 종료", onclick: async (e) => {
            e.target.disabled = true;
            const r = await hub.sb.rpc("lesson_flow_set_live", { p_flow_id: f.id, p_live: false });
            if (r.error) { e.target.disabled = false; alert("수업을 끝내지 못했습니다. 다시 시도해 주세요."); return; }
            notify(f, r.data);
            f.is_live = false; draw();
          } })
        : h("a", { class: "btn small ghost", href: `/flow.html?edit=${f.id}`, text: "고치기" }),
      !f.is_live && h("button", { class: "btn small ghost end", type: "button", text: "삭제", onclick: async (e) => {
          if (!confirm(`'${f.title}' 수업 흐름을 삭제할까요? 설문·보드 같은 활동 자체는 지워지지 않습니다.`)) return;
          e.target.disabled = true;
          const d = await hub.sb.from("lesson_flows").delete().eq("id", f.id);
          if (d.error) { e.target.disabled = false; alert("삭제하지 못했습니다. 다시 시도해 주세요."); return; }
          // 이 수업 흐름의 학생 입장 링크(QR)와 최근 활동 기록도 함께 지운다
          await hub.sb.from("share_links").delete().eq("app_slug", "flow").eq("content_id", f.id);
          await hub.sb.from("activity_index").delete().eq("app_slug", "flow").eq("content_id", f.id);
          flows.splice(flows.indexOf(f), 1);
          flows.length ? draw() : drawFlows(flows, bySlug, hub, actByKey);
        } }));
  }));
  draw();
}

/* ───────── 시작 ───────── */
const q = new URLSearchParams(location.search);
try {
  const st = await getAuthState();
  if (st.status === "signed_out") location.replace(PATHS.landing);   // 첫 화면(/)이 로그인·학생 입장을 맡는다
  else await renderHome();          // 미인증·정지·오류는 initHub가 인증 화면 이동이나 안내로 처리
} catch {
  location.replace(`${PATHS.landing}?reason=network`);
}
