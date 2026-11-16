// "학생 초대" 창: 활동 하나에 링크 하나를 연결해 링크·QR을 보여 준다.
// 링크 토큰은 DB가 만든다(추측 불가, 클라이언트는 토큰을 정할 수 없음). 참여 코드는 DB 함수(issue_join_code)가 만든다.
import { QR_URL } from "./config.js";
import { h, ensureStyle } from "./ui.js";
import { studentLink, isUuid, isSlug } from "./util.js";

const COLS = "id, token, join_code, class_mode, expires_at, is_active";
const inflight = new Map(); // 같은 활동에 링크가 두 개 생기지 않도록 동시 생성을 막는다

async function getOrCreateLink(hub, appSlug, contentId) {
  const key = `${appSlug}:${contentId}`;
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    const found = await hub.sb.from("share_links").select(COLS).eq("app_slug", appSlug).eq("content_id", contentId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (found.error) throw found.error;
    if (found.data) return found.data;
    const made = await hub.sb.from("share_links").insert({ teacher_id: hub.user.id, app_slug: appSlug, content_id: contentId, class_mode: hub.profile.homeroom_grade != null ? "auto" : "manual" }).select(COLS).single();
    if (made.error) throw made.error;
    return made.data;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function qrSvg(text) {
  const { default: qrcode } = await import(QR_URL);
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), pad = 4, size = n + pad * 2;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "학생 입장 QR 코드");
  svg.setAttribute("shape-rendering", "crispEdges");
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}

const isExpired = (l) => !!l.expires_at && new Date(l.expires_at) < new Date();

export async function openInvite(hub, { appSlug, contentId, title = "" } = {}) {
  if (!isSlug(appSlug) || !isUuid(contentId)) throw new Error("openInvite: appSlug·contentId 형식이 올바르지 않습니다");
  ensureStyle();
  const dlg = h("dialog", { class: "hub-dialog" });
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.append(h("p", { text: "불러오는 중…" }));
  dlg.showModal();

  let link;
  const fail = (e) => {
    dlg.replaceChildren(h("h2", { text: "학생 초대" }), h("p", { class: "hub-error", text: "링크를 만들거나 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." }),
      h("div", { class: "hub-row" }, h("button", { class: "hub-btn", type: "button", text: "닫기", onclick: () => dlg.close() })));
    console.error("openInvite:", e?.message || e);
  };
  try { link = await getOrCreateLink(hub, appSlug, contentId); } catch (e) { return fail(e); }

  async function patch(values) {
    const r = await hub.sb.from("share_links").update(values).eq("id", link.id).select(COLS).single();
    if (r.error) { statusEl.textContent = "저장하지 못했습니다. 다시 시도해 주세요."; statusEl.className = "hub-error"; return; }
    link = r.data; render();
  }

  let statusEl;
  function render() {
    const url = studentLink(location.origin, link.token);
    const off = !link.is_active || isExpired(link);
    const input = h("input", { class: "hub-input", type: "text", readonly: true, value: url, "aria-label": "학생 입장 링크" });
    const copyBtn = h("button", { class: "hub-btn hub-primary", type: "button", text: "복사" });
    copyBtn.onclick = async () => {
      try { await navigator.clipboard.writeText(url); } catch { input.select(); document.execCommand("copy"); }
      copyBtn.textContent = "복사했어요"; setTimeout(() => (copyBtn.textContent = "복사"), 1500);
    };
    const qrBox = h("div", { class: "hub-qr" + (off ? " hub-off" : "") }, h("span", { class: "hub-muted", text: "QR 만드는 중…" }));
    qrSvg(url).then((svg) => qrBox.replaceChildren(svg))
      .catch(() => qrBox.replaceChildren(h("span", { class: "hub-muted", text: "QR을 만들지 못했어요. 링크는 그대로 쓸 수 있어요." })));

    const radio = (value, label) => h("label", {}, h("input", { type: "radio", name: "hub-mode", value, checked: link.class_mode === value, onchange: () => patch({ class_mode: value }) }), " ", label);
    const needHome = link.class_mode === "auto" && hub.profile.homeroom_grade == null; // 담임이 없으면 서버가 학생 선택 방식으로 처리
    const expSel = h("select", { class: "hub-input", "aria-label": "링크 유효 기간", onchange: (e) => {
      const days = e.target.value === "none" ? null : Number(e.target.value);
      patch({ expires_at: days ? new Date(Date.now() + days * 86400e3).toISOString() : null });
    } },
      h("option", { value: "none", text: link.expires_at ? "기간 바꾸기…" : "기간 제한 없음" }),
      h("option", { value: "1", text: "지금부터 1일" }), h("option", { value: "7", text: "지금부터 7일" }), h("option", { value: "none", text: "제한 없음으로" }));
    statusEl = h("p", { class: "hub-muted", role: "status", text: off ? (link.is_active ? "유효 기간이 지나 쓸 수 없는 링크예요." : "사용을 중지한 링크예요.") : "학생이 이 링크나 QR로 들어옵니다." });

    dlg.replaceChildren(
      h("h2", { text: "학생 초대" }),
      title && h("div", { class: "hub-muted", text: title }),
      statusEl,
      h("div", { class: "hub-row" }, input, copyBtn),
      qrBox,
      h("div", { class: "hub-row" },
        link.join_code
          ? h("span", {}, "참여 코드 ", h("b", { style: "font-size:1.6em;letter-spacing:.15em", text: link.join_code }))
          : h("span", { class: "hub-muted", text: "QR을 못 쓰는 기기는 참여 코드로 들어올 수 있어요." }),
        h("span", { class: "hub-spacer" }),
        h("button", { class: "hub-btn", type: "button", text: link.join_code ? "코드 새로 만들기" : "참여 코드 만들기", onclick: async () => {
          const r = await hub.sb.rpc("issue_join_code", { p_link_id: link.id });
          if (r.error) { statusEl.textContent = "참여 코드를 만들지 못했습니다."; statusEl.className = "hub-error"; return; }
          link = { ...link, join_code: r.data }; render();
        } })),
      link.join_code && h("p", { class: "hub-muted", text: `학생은 ${location.host}/join.html 에서 코드를 입력합니다.` }),
      h("fieldset", { style: "border:0;padding:0;margin:.5rem 0" },
        h("legend", { class: "hub-muted", text: "학생이 반을 입력하는 방식" }),
        h("div", { class: "hub-row" }, radio("auto", "자동(내 담임 반, 이름만 입력)"), radio("manual", "학생이 학년·반·이름 입력")),
        needHome && h("p", { class: "hub-muted", text: "자동을 쓰려면 내 정보에서 담임 학년·반을 설정해 주세요." })),
      h("div", { class: "hub-row" }, h("span", { class: "hub-muted", text: "유효 기간" }), expSel),
      h("div", { class: "hub-row" },
        h("button", { class: "hub-btn", type: "button", text: link.is_active ? "링크 사용 중지" : "다시 켜기", onclick: () => patch({ is_active: !link.is_active }) }),
        h("span", { class: "hub-spacer" }),
        h("button", { class: "hub-btn", type: "button", text: "닫기", onclick: () => dlg.close() })),
    );
  }
  render();
}
