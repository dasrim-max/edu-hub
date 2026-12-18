// "학생 초대" 창(공통 팝업): 활동이나 수업 흐름 하나에 링크 하나를 연결해 입장 링크·QR·참여 코드를 보여 준다.
// 구성과 문구는 고정이고, 색·모서리·글꼴만 --pop-* 변수(앱 스타일)를 따른다(packages/shared/ui/DESIGN.md 4번).
// 링크 토큰은 DB가 만든다(추측 불가, 클라이언트는 토큰을 정할 수 없음). 참여 코드는 DB 함수(issue_join_code)가 만든다.
// 모든 글자는 textContent 로만 넣는다(활동 제목은 교사가 입력한 글).
// 입장 방식(2026-12-16): "학생별"(번호·비밀 그림, 기본) | "학급으로"(번호 없이 "○학년 ○반"). 학급으로는 관리자 앱 등록에서
// "학급으로 입장 허용"을 켠 앱만(앱 바구니는 든 앱 모두) 고를 수 있다. 학급 링크는 [QR 새로 만들기](renew_share_link)로 퍼진 QR 을 막는다.
// "별명으로"(2026-12-18): 학생 명단 없이 별명만 골라 학생마다 참여. "별명으로 입장 허용"을 켠 앱만. 들어온 때부터 1시간,
// 링크를 끄거나 QR 을 새로 만들면 별명 학생과 그 앱 기록이 지워진다(한 시간짜리 수업용).
import { QR_URL } from "./config.js";
import { h } from "./ui.js";
import { studentLink, isUuid, isSlug } from "./util.js";
import { ensureDesignCss } from "./design.js";
import { ask } from "./dialog.js";

const BASE_COLS = "id, token, join_code, class_mode, expires_at, is_active";
let COLS = `${BASE_COLS}, entry_mode`;   // DB 변경(20261216205936_class_entry) 전이면 entry_mode 없이(아래 selectLink)

/** 링크 읽기. entry_mode 칸이 아직 없는 DB(42703)면 한 번만 예전 칸으로 바꿔 다시 읽는다 */
async function selectLink(run) {
  const r = await run(COLS);
  if (r.error?.code === "42703" && COLS !== BASE_COLS) { COLS = BASE_COLS; return run(COLS); }
  return r;
}

/** 이 링크로 열리는 앱들이 모두 "학급으로 입장 허용"(col "class_entry") 또는 "별명으로 입장 허용"(col "nick_entry")인지
 *  (앱 바구니는 든 앱 모두, 앱이 아직 없으면 허용). 칸이 없거나 못 읽으면 false */
async function entryAllowed(hub, appSlug, contentId, col) {
  try {
    let slugs = [appSlug];
    if (appSlug === "flow") {
      const st = await hub.sb.from("lesson_flow_steps").select("app_slug").eq("flow_id", contentId);
      if (st.error) return false;
      slugs = [...new Set((st.data || []).map((x) => x.app_slug))];
      if (!slugs.length) return true;
    }
    const r = await hub.sb.from("apps").select(`slug, ${col}`).in("slug", slugs);
    return !r.error && r.data.length === slugs.length && r.data.every((a) => a[col] === true);
  } catch { return false; }
}
const inflight = new Map(); // 같은 활동에 링크가 두 개 생기지 않도록 동시 생성을 막는다

async function getOrCreateLink(hub, appSlug, contentId) {
  const key = `${appSlug}:${contentId}`;
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    const found = await selectLink((cols) => hub.sb.from("share_links").select(cols).eq("app_slug", appSlug).eq("content_id", contentId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle());
    if (found.error) throw found.error;
    if (found.data) return found.data;
    const made = await selectLink((cols) => hub.sb.from("share_links").insert({ teacher_id: hub.user.id, app_slug: appSlug, content_id: contentId, class_mode: hub.profile.homeroom_grade != null ? "auto" : "manual" }).select(cols).single());
    if (made.error) throw made.error;
    return made.data;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** 글(주소)로 실제 QR(SVG)을 만든다. 태블릿 실명 넣기 QR 도 같은 것을 쓴다 */
export async function qrSvg(text, label = "학생 입장 QR") {
  const { default: qrcode } = await import(QR_URL);
  const qr = qrcode(0, "M");
  // # 뒤가 영문 대문자·숫자·기호뿐이면(태블릿 실명 넣기) 그 부분은 QR 영숫자 모드로 담아 QR 을 작게 한다
  const at = text.indexOf("#"), tail = at >= 0 ? text.slice(at + 1) : "";
  if (tail.length > 40 && /^[0-9A-Z $%*+\-./:]+$/.test(tail)) { qr.addData(text.slice(0, at + 1), "Byte"); qr.addData(tail, "Alphanumeric"); }
  else qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), pad = 2, size = n + pad * 2;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("class", "ss-invite__qr");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  svg.setAttribute("shape-rendering", "crispEdges");
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", d);
  path.setAttribute("fill", "#12241c");
  svg.append(path);
  return svg;
}

const isExpired = (l) => !!l.expires_at && new Date(l.expires_at) < new Date();
const untilText = (iso) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${d.getHours()}시까지`;
};
let seq = 0;

/** 학생 초대 창을 연다. appSlug "flow" 면 수업 흐름(QR 하나로 모든 활동에 입장) */
export async function openInvite(hub, { appSlug, contentId, title = "" } = {}) {
  if (!isSlug(appSlug) || !isUuid(contentId)) throw new Error("openInvite: appSlug·contentId 형식이 올바르지 않습니다");
  await ensureDesignCss();
  const n = ++seq, tid = `ss-invite-title-${n}`;
  const isFlow = appSlug === "flow";
  const lastFocus = document.activeElement;
  const modal = h("div", { class: "ss-modal ss-modal--wide" });
  const scrim = h("div", { class: "ss-scrim", role: "dialog", "aria-modal": "true", "aria-labelledby": tid }, modal);
  const close = () => { scrim.remove(); removeEventListener("keydown", onKey); lastFocus?.focus?.(); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  addEventListener("keydown", onKey);
  scrim.addEventListener("click", (e) => { if (e.target === scrim) close(); });
  document.body.append(scrim);

  const head = (badge) => h("div", { class: "ss-modal__head" }, h("h2", { id: tid, text: title || "학생 초대" }), badge);
  const closeBtn = () => h("button", { class: "ss-btn ss-btn--main", type: "button", text: "닫기", onclick: close });
  modal.replaceChildren(head(null), h("div", { class: "ss-modal__body" }, h("p", { class: "ss-invite__hint", text: "불러오는 중…" })));

  let link, canClass = false, canNick = false;
  try {
    [link, canClass, canNick] = await Promise.all([getOrCreateLink(hub, appSlug, contentId),
      entryAllowed(hub, appSlug, contentId, "class_entry"), entryAllowed(hub, appSlug, contentId, "nick_entry")]);
  }
  catch (e) {
    console.error("openInvite:", e?.message || e);
    modal.replaceChildren(head(null),
      h("div", { class: "ss-modal__body" }, h("div", { class: "ss-alert ss-alert--error", role: "alert", text: "입장 링크를 만들거나 불러오지 못했어요. 잠시 후 다시 시도해 주세요." })),
      h("div", { class: "ss-modal__foot" }, closeBtn()));
    return;
  }

  const status = h("div", { class: "ss-alert ss-alert--error", role: "alert", hidden: true });
  const oops = (t) => { status.textContent = t; status.hidden = false; };
  async function patch(values) {
    const r = await selectLink((cols) => hub.sb.from("share_links").update(values).eq("id", link.id).select(cols).single());
    if (r.error) { oops("저장하지 못했어요. 다시 시도해 주세요."); return; }
    link = r.data; render();
  }

  function render() {
    const url = studentLink(location.origin, link.token);
    const off = !link.is_active || isExpired(link);
    const badge = !link.is_active ? h("span", { class: "ss-badge ss-badge--off", text: "사용 중지" })
      : isExpired(link) ? h("span", { class: "ss-badge ss-badge--expired", text: "기간 만료" })
      : h("span", { class: "ss-badge ss-badge--on", text: "사용 중" });

    // 입장 링크 + 복사
    const linkId = `ss-invite-link-${n}`;
    const input = h("input", { class: "ss-input", id: linkId, readonly: true, value: url });
    const copy = h("button", { class: "ss-btn ss-btn--yellow", type: "button", text: "복사" });
    copy.onclick = async () => {
      const done = (t) => { copy.textContent = t; setTimeout(() => (copy.textContent = "복사"), 1500); };
      try { await navigator.clipboard.writeText(url); done("복사했어요"); } catch { input.select(); done("선택했어요"); }
    };

    // 참여 코드
    const codeBtn = h("button", { class: "ss-btn ss-btn--sm", type: "button", text: link.join_code ? "새로 만들기" : "만들기" });
    codeBtn.onclick = async () => {
      codeBtn.disabled = true;
      const r = await hub.sb.rpc("issue_join_code", { p_link_id: link.id });
      if (r.error) { codeBtn.disabled = false; oops("참여 코드를 만들지 못했어요. 다시 시도해 주세요."); return; }
      link = { ...link, join_code: r.data }; render();
    };

    // 입장 방식(학생별 | 학급으로) · 반 입력 방식 · 유효 기간
    const isClass = link.entry_mode === "class", isNick = link.entry_mode === "nick";
    const radio = (value, label) => h("label", { class: "ss-check" },
      h("input", { type: "radio", name: `ss-inv-mode-${n}`, value, checked: link.class_mode === value, onchange: () => patch({ class_mode: value }) }), ` ${label}`);
    const entryRadio = (value, label, disabled = false) => h("label", { class: "ss-check" },
      h("input", { type: "radio", name: `ss-inv-entry-${n}`, value, disabled, checked: (link.entry_mode || "student") === value, onchange: () => patch({ entry_mode: value }) }), ` ${label}`);
    const showEntry = "entry_mode" in link && (canClass || isClass || canNick || isNick);
    const classWord = hub.profile.homeroom_grade != null && link.class_mode === "auto" ? `${hub.profile.homeroom_grade}학년 ${hub.profile.homeroom_class}반` : "고른 반";
    const renewBtn = h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "QR 새로 만들기" });
    renewBtn.onclick = async () => {
      const yes = await ask({ title: "QR을 새로 만들까요?", text: "지금 이 QR·참여 코드로 들어와 있는 기기는 모두 나가요. 새 QR을 다시 찍어야 들어올 수 있어요.", ok: "새로 만들기" });
      if (!yes) return;
      renewBtn.disabled = true;
      const r = await hub.sb.rpc("renew_share_link", { p_link_id: link.id });
      if (r.error) { renewBtn.disabled = false; oops("QR을 새로 만들지 못했어요. 다시 시도해 주세요."); return; }
      const again = await selectLink((cols) => hub.sb.from("share_links").select(cols).eq("id", link.id).single());
      if (again.error) { oops("새 QR을 불러오지 못했어요. 창을 닫았다가 다시 열어 주세요."); return; }
      link = again.data; render();
    };
    const needHome = link.class_mode === "auto" && hub.profile.homeroom_grade == null;
    const expId = `ss-inv-exp-${n}`;
    const keep = link.expires_at && !isExpired(link);
    const exp = h("select", { class: "ss-select", id: expId },
      keep && h("option", { value: "keep", text: untilText(link.expires_at) }),
      h("option", { value: "7", text: "7일" }), h("option", { value: "1", text: "1일" }),
      h("option", { value: "none", text: "제한 없음" }));
    exp.value = keep ? "keep" : link.expires_at ? "7" : "none";
    exp.onchange = () => {
      if (exp.value === "keep") return;
      const days = exp.value === "none" ? null : Number(exp.value);
      patch({ expires_at: days ? new Date(Date.now() + days * 86400e3).toISOString() : null });
    };

    const qrBox = h("div", {}, h("p", { class: "ss-invite__hint", text: "QR 만드는 중…" }));
    qrSvg(url).then((svg) => { svg.classList.toggle("is-off", off); qrBox.replaceChildren(svg); })
      .catch(() => qrBox.replaceChildren(h("p", { class: "ss-invite__hint", text: "QR을 만들지 못했어요. 링크는 그대로 쓸 수 있어요." })));

    modal.replaceChildren(
      head(badge),
      h("div", { class: "ss-modal__body" },
        isFlow && h("div", { class: "ss-alert", text: "QR 하나로 모든 활동에 입장합니다." }),
        needHome && h("div", { class: "ss-alert ss-alert--warn", text: "자동 방식은 담임 학년·반이 필요해요. 내 정보에서 담임 학년·반을 정해 주세요." }),
        isClass && !canClass && h("div", { class: "ss-alert ss-alert--warn", text: "학급으로 입장을 허용하지 않은 앱이 들어 있어 학생이 들어올 수 없어요. 입장 방식을 \"학생별\"로 바꿔 주세요." }),
        isClass && h("div", { class: "ss-alert ss-invite__classnote" },
          h("span", { text: `이 QR로 들어온 기기는 번호 없이 ${classWord} 기록으로 인정돼요. QR 사진이 밖으로 퍼졌으면 새로 만들어 주세요.` }), renewBtn),
        isNick && !canNick && h("div", { class: "ss-alert ss-alert--warn", text: "별명으로 입장을 허용하지 않은 앱이 들어 있어 학생이 들어올 수 없어요. 입장 방식을 \"학생별\"로 바꿔 주세요." }),
        isNick && h("div", { class: "ss-alert ss-invite__classnote" },
          h("span", { text: `학생 명단 없이 ${classWord} 학생이 별명만 골라 참여해요. 들어온 때부터 1시간이 지나거나 링크를 끄면 별명 학생과 기록이 지워져요.` }), renewBtn),
        status,
        h("div", { class: "ss-invite" },
          h("div", { class: "ss-invite__main" },
            h("div", {}, h("label", { class: "ss-label", for: linkId, text: "입장 링크" }), h("div", { class: "ss-invite__link" }, input, copy)),
            h("div", {},
              h("span", { class: "ss-label", text: "참여 코드" }),
              h("div", { class: "ss-code-big", text: link.join_code || "------", "aria-label": link.join_code ? `참여 코드 ${link.join_code.split("").join(" ")}` : "참여 코드 없음" }),
              h("div", { class: "ss-invite__coderow" }, h("span", { class: "ss-invite__hint", text: "QR을 못 쓰는 기기는 코드로 들어와요." }), codeBtn)),
            showEntry && h("div", { class: "ss-invite__opts" },
              h("div", { role: "radiogroup", "aria-label": "입장 방식" }, h("span", { class: "ss-label", text: "입장 방식" }),
                entryRadio("student", "학생별 (내 번호로)"), entryRadio("class", "학급으로 (번호 없이 바로)", !canClass && !isClass),
                (canNick || isNick) && entryRadio("nick", "별명으로 (명단 없이, 1시간)", !canNick && !isNick))),
            h("div", { class: "ss-invite__opts" },
              h("div", {}, h("span", { class: "ss-label", text: "반 입력 방식" }),
                ...(isClass || isNick ? [radio("auto", "자동 (내 담임 반)"), radio("manual", "학생이 학년·반 고르기")]
                  : [radio("auto", "자동 (내 담임 반, 이름만)"), radio("manual", "학생이 학년·반·이름 입력")])),
              h("div", {}, h("label", { class: "ss-label", for: expId, text: "유효 기간" }), exp))),
          qrBox)),
      h("div", { class: "ss-modal__foot" },
        h("button", { class: "ss-btn ss-modal__foot-start" + (link.is_active ? " ss-btn--danger" : ""), type: "button",
          text: link.is_active ? "링크 사용 중지" : "다시 켜기", onclick: () => patch({ is_active: !link.is_active }) }),
        closeBtn()),
    );
  }
  render();
  modal.querySelector(".ss-modal__foot .ss-btn--main")?.focus();
}
