// 공통 화면 모듈의 입구. 앱은 이 한 줄로 로그인·교사 인증·역할 확인을 통과한다:
//   const hub = await initHub({ appName: "모아보드", appVersion: "1.0", appSlug: "moaboard", topbar: "#bar" });
// 통과하지 못하면(로그인 안 함·미인증·정지) 알맞은 화면으로 보내고 이 함수는 끝나지 않는다.
import { requireTeacher, logout, getClient, getAuthState, goToLogin, signInWithKakao, signInWithGoogle, ensurePrivacy, rememberPrivacyAgree, agreePrivacy, goToConsent, rememberNext, takeNext, sendTeacherCode, verifyTeacherCode, deleteAccount, teacherSchool } from "./session.js";
import { mountTopBar } from "./topbar.js";
import { openInvite } from "./invite.js";
import { startIdleLogout } from "./idle.js";
import { recordActivity, removeActivity } from "./activity.js";
import { isEmbedded, isLaunchedFromHub } from "./embed.js";
import { syncTeacherPrefs } from "./prefs.js";
import { setAppStyle } from "./design.js";
import { mountFlowDock } from "./dock.js";
import { mountAppBadge } from "./appbadge.js";
import { appGate, mountQuotaStrip } from "./quota.js";

/**
 * @param {object}  o
 * @param {string}  [o.appName]  상단 바에 보일 앱 이름
 * @param {string}  [o.appHome]    앱 첫 화면 주소(예: "./"). 주면 앱 이름표의 앱 이름이 링크가 된다(같은 사이트만)
 * @param {string}  [o.appVersion] 앱 버전(예: "1.0"). 앱 이름표(쌤허브가 띄운 앱 창 왼쪽 위)에 "v1.0" 으로 보인다. 앱 코드가 기준(관리자 표에는 두지 않음)
 * @param {string|Element} [o.topbar]  상단 바를 넣을 요소(선택자 또는 요소). 없으면 상단 바를 만들지 않는다
 * @param {string}  [o.appSlug]  앱 화면이면 앱 slug: 관리자 앱 등록 표의 "스타일 번호"를 <html data-app-style> 로 넣는다
 * @param {boolean} [o.admin]    true면 관리자만 통과
 * @param {boolean|{minutes?:number,warnSeconds?:number,viewOnly?:boolean}} [o.idle]  자동 로그아웃(기본 꺼짐; 학생 화면은 5단계에서 20분으로 켠다)
 */
export async function initHub({ appName = "", appVersion = "", appHome = "", appSlug = "", topbar, admin = false, idle = false } = {}) {
  const st = await requireTeacher({ admin });
  let app = null;
  if (appSlug) {
    ({ data: app } = await st.sb.from("apps").select("style_code,name,icon").eq("slug", appSlug).maybeSingle());
    setAppStyle(app?.style_code);
  }
  const hub = {
    sb: st.sb, session: st.session, user: st.user, profile: st.profile,
    logout: (o) => logout(o),
    openInvite: (o) => openInvite(hub, o),
    recordActivity: (o) => recordActivity(hub, o),
    removeActivity: (o) => removeActivity(hub, o),
  };
  // 쌤허브가 띄운 앱 창(단독 실행·수업 흐름): 왼쪽 위에 앱 이름표(이름 + 버전)가 늘 떠 있다(/shared/appbadge.js).
  // 이름은 앱이 넘긴 appName, 없으면 관리자 앱 등록 표의 이름. 틀 안·학생 화면에는 없다
  if (isLaunchedFromHub() && !isEmbedded() && (appName || app?.name)) hub.badge = mountAppBadge({ name: appName || app.name, version: appVersion, home: appHome });
  if (topbar) hub.topbar = mountTopBar(topbar, { appName: appName || app?.name || "", appVersion, hub });
  // 앱 사용량 한도: 이번 달 한도를 다 썼거나 관리자가 멈춘 앱이면 위에 알림 띠(교사는 앱을 그대로 쓴다, 기다리지 않음)
  if (appSlug && !isEmbedded()) appGate(appSlug, st.sb).then(mountQuotaStrip).catch(() => {});
  syncTeacherPrefs(hub);   // 화면 색상·홈 앱 목록 방식: 계정 값을 적용하고, 바꾸면 계정에 저장(디자인 테마를 쓰는 화면만)
  // 수업 흐름 틀 안에서는 자동 로그아웃을 바깥 화면에 맡긴다
  if (idle && !isEmbedded()) hub.idle = startIdleLogout(hub, typeof idle === "object" ? idle : {});
  // 수업 흐름으로 연 앱 창(주소 flow=)이면 아래 가운데에 수업 흐름 위젯. 단독 실행·틀 안·학생 화면에는 없다
  if (!isEmbedded()) mountFlowDock(hub).catch((e) => console.warn("flow dock:", e?.message || e));
  // 다른 탭에서 로그아웃하면 이 탭도 로그인 화면으로 간다
  st.sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") goToLogin(); });
  return hub;
}

export { requireTeacher, logout, getClient, getAuthState, goToLogin, signInWithKakao, signInWithGoogle, ensurePrivacy, rememberPrivacyAgree, agreePrivacy, goToConsent, rememberNext, takeNext, sendTeacherCode, verifyTeacherCode, deleteAccount, teacherSchool };
export { initStudent, studentLogout, studentCall, loadStudent, saveStudent, clearStudent, HubError, studentLabel, labelFor } from "./student.js";
export { initApp } from "./app.js";
export { ask, openModal, openDrawer, errorBox, emptyBox, loadingBox } from "./dialog.js";
export { pickContent } from "./pick.js";
export { local } from "./local.js";
export { mountTopBar, openInvite, startIdleLogout, recordActivity, removeActivity, isEmbedded, isLaunchedFromHub };
export { ensureDesignCss, setAppStyle } from "./design.js";
