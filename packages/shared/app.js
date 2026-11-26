// 앱 입구 한 줄: 쌤허브 교사로 열렸는지, 학생으로 열렸는지, 로그인 없는 단독 실행인지 알아서 가르고 알맞은 공통 입구를 부른다.
//   import { initApp } from "/shared/app.js";
//   const app = await initApp({ appSlug: "moaboard", appVersion: "1.0", appHome: "./" });
//   if (app.role === "teacher") { /* app.hub: initHub 가 돌려주는 값 */ }
//   else if (app.role === "student") { /* app.me: initStudent 가 돌려주는 값(me.call 포함). app.isEntry 면 "앱 전체"로 들어온 것 → 고르기 화면(pickContent) */ }
//   else { /* app.role === "guest": 로그인 없는 단독 실행 */ }
//
// 열리는 방식(주소로 판단, util.js detectRole):
//   ?as=student[&c=콘텐츠 번호] → "student"  (c 가 없거나 이상하면 APP_ENTRY_ID = 앱 첫 화면)
//   ?launch=hub 또는 ?flow=…   → "teacher"  (쌤허브가 띄운 창)
//   그 밖의 주소              → guest: true 인 앱이면 "guest"(로그인 없이 바로), 아니면 "teacher"(로그인 화면으로 보냄)
// 로그인 없는 단독 실행은 앱이 guest: true 를 줄 때만 열린다(회원만 열리게 하려면 주지 않는다).
// 이 파일은 가볍다: 교사·학생일 때만 index.js(로그인·Supabase)를 불러오므로, 인터넷 없이 열리는 단독 앱(guest)도 이 파일은 쓸 수 있다.
import { APP_ENTRY_ID } from "./config.js";
import { isLaunchedFromHub } from "./embed.js";
import { detectRole, studentContentId } from "./util.js";

/**
 * @param {object}  o
 * @param {string}  o.appSlug     관리자 앱 등록 표의 slug
 * @param {string}  [o.appName]   앱 이름(없으면 관리자 표의 이름)
 * @param {string}  [o.appVersion] 앱 버전(예: "1.0"). 교사 앱 이름표에 v1.0 으로 보인다
 * @param {string}  [o.appHome]   앱 첫 화면 주소(예: "./")
 * @param {string|Element} [o.topbar] 앱 버튼(hub.topbar.addAction)을 쓸 때만
 * @param {boolean} [o.guest=false] 로그인 없는 단독 실행을 허용할지
 * @param {boolean|object} [o.idle] 자동 로그아웃: 교사는 initHub 의 idle, 학생은 initStudent 의 idle(기본 켜짐, 결과만 보는 화면은 { viewOnly: true })
 * @returns {Promise<{role:"teacher"|"student"|"guest", appSlug:string, hub:object|null, me:object|null, contentId:string|null, isEntry:boolean}>}
 */
export async function initApp({ appSlug, appName = "", appVersion = "", appHome = "", topbar, guest = false, idle } = {}) {
  if (!appSlug) throw new Error("initApp: appSlug 가 필요해요");
  const role = detectRole(location.search, { guest, launchedFromHub: isLaunchedFromHub() });
  const base = { role, appSlug, hub: null, me: null, contentId: null, isEntry: false };
  if (role === "guest") return base;
  const { initHub, initStudent } = await import("./index.js");
  if (role === "student") {
    const contentId = studentContentId(location.search, APP_ENTRY_ID);
    const me = await initStudent({ appSlug, contentId, ...(idle !== undefined ? { idle } : {}) });
    return { ...base, me, contentId, isEntry: contentId === APP_ENTRY_ID };
  }
  const hub = await initHub({ appSlug, appName, appVersion, appHome, topbar, ...(idle !== undefined ? { idle } : {}) });
  return { ...base, hub };
}
