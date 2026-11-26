// "앱 전체"(APP_ENTRY_ID)로 들어온 학생의 고르기 화면: 보드 고르기, 미션 세트 고르기처럼 "무엇을 열지" 한 가지만 묻는다.
// 학생 화면 규칙(글자 20px 이상·터치 52px 이상·한 화면에 하나)을 여기서 지키고, 앱은 목록과 "고르면 할 일"만 넘긴다.
//   import { pickContent } from "/shared/pick.js";
//   await pickContent({ root: "#app", title: "보드를 골라요", load: async () => (await me.call("moa-student", { action: "boards" })).boards.map((b) => ({ id: b.id, title: b.title, sub: "카드 12장" })), onPick: (item) => openBoard(item.id) });
// 목록은 items(배열) 아니면 load(불러오는 함수)로 준다. load 면 불러오는 중·오류(다시 시도)·빈 상태를 알아서 보여 준다.
// 하나뿐이면 고르게 하지 않고 바로 연다(autoOpen: false 로 끌 수 있음). 빈 상태는 emptyText 로 안내(예: "선생님이 아직 준비하지 않았어요").
import { h } from "./ui.js";
import { ensureDesignCss } from "./design.js";
import { emptyBox, errorBox, loadingBox } from "./dialog.js";
import { pickPlan } from "./util.js";

/**
 * @param {object} o
 * @param {string|Element} [o.root]  화면을 그릴 요소(선택자 또는 요소). 없으면 <body> 맨 뒤에 새로 만든다
 * @param {string}  [o.title]     예: "보드를 골라요"
 * @param {string}  [o.text]      제목 아래 안내 한 줄
 * @param {Array<{id:string,title:string,sub?:string}>} [o.items]
 * @param {() => Promise<Array>} [o.load]  items 대신 불러오는 함수
 * @param {(item) => any} o.onPick  고르면(또는 하나뿐이라 바로 열 때) 부른다. 이 안에서 던진 오류는 오류 상자로 보인다
 * @param {boolean} [o.autoOpen=true]
 * @param {string}  [o.emptyTitle]
 * @param {string}  [o.emptyText]
 * @returns {Promise<{el: Element, reload: () => Promise<void>}>}  첫 그리기가 끝나면 끝난다
 */
export async function pickContent({ root, title = "골라 주세요", text = "", items = null, load = null, onPick, autoOpen = true,
  emptyTitle = "고를 수 있는 것이 없어요", emptyText = "선생님께 알려 주세요." } = {}) {
  ensureDesignCss();
  const host = typeof root === "string" ? document.querySelector(root) : root;
  const el = host || h("main", { class: "ss-pick" });
  if (!host) document.body.append(el);
  el.classList.add("ss-pick");

  const frame = (...kids) => el.replaceChildren(...[h("h1", { class: "ss-pick__title", text: title }), text ? h("p", { class: "ss-pick__text", text }) : null, ...kids].filter(Boolean));
  const open = async (item) => {
    try { await onPick?.(item); } catch (e) { show([], e?.message || "열지 못했어요. 다시 해 주세요."); }
  };
  function show(list, errMsg) {
    if (errMsg) { frame(errorBox(errMsg, () => reload())); return; }
    const plan = pickPlan(list, { autoOpen });
    if (plan === "empty") { frame(emptyBox(emptyTitle, emptyText)); return; }
    if (plan === "open") { open(list[0]); return; }
    const ul = h("div", { class: "ss-pick__list", role: "list" },
      list.map((it) => h("button", { class: "ss-pick__item", type: "button", role: "listitem", onclick: () => open(it) },
        h("b", { text: String(it.title ?? "") }), it.sub ? h("small", { text: String(it.sub) }) : null)));
    frame(ul);
  }
  async function reload() {
    if (typeof load !== "function") { show(items || []); return; }
    frame(loadingBox());
    let list;
    try { list = await load(); } catch (e) { show([], e?.message || "불러오지 못했어요. 인터넷 연결을 확인해 주세요."); return; }
    show(Array.isArray(list) ? list : []);
  }
  await reload();
  return { el, reload };
}
