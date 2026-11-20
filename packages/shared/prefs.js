// 교사 개인 설정(화면 색상 a~f, 홈 앱 목록 방식 quick/tiles/shelf/catalog)을 계정에 저장하고, 로그인하면 계정 값을 적용한다.
// 화면에서는 packages/shared/ui/js/theme.js 의 SSTheme.set()·setHome() 을 그대로 쓰고, 그때 나오는 'ss:palette'·'ss:home' 이벤트를 받아 저장한다.
const PALS = ["a", "b", "c", "d", "e", "f"], HOMES = ["quick", "tiles", "shelf", "catalog"];
let bound = false;

export function syncTeacherPrefs(hub) {
  const T = window.SSTheme;
  if (!T || !hub?.profile) return;              // 디자인 테마를 쓰지 않는 화면(앱 등)은 건너뛴다
  const p = hub.profile;
  if (PALS.includes(p.palette) && T.get() !== p.palette) T.set(p.palette);
  if (HOMES.includes(p.home_layout) && T.getHome() !== p.home_layout) T.setHome(p.home_layout);
  if (bound) return;
  bound = true;
  const save = async (col, value) => {
    if (hub.profile[col] === value) return;
    const prev = hub.profile[col];
    hub.profile[col] = value;
    const { error } = await hub.sb.from("profiles").update({ [col]: value }).eq("id", hub.user.id);
    if (error) { hub.profile[col] = prev; console.warn("설정을 저장하지 못했어요:", error.message); }
  };
  document.addEventListener("ss:palette", (e) => save("palette", e.detail));
  document.addEventListener("ss:home", (e) => save("home_layout", e.detail));
}
