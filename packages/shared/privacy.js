// 개인정보 수집·이용 동의 상자(첫 화면·로그인·동의 화면이 같이 쓴다). 문구는 여기 한 곳에서만 고친다.
// 처리방침 전문은 /privacy.html, 판(시행일)은 config.js 의 PRIVACY_VERSION. 수집 항목·목적·보유 기간을 바꾸면 처리방침과 함께 고치고 판을 올린다.
import { h } from "./ui.js";
import { PATHS } from "./config.js";

/** 동의 받을 때 알려야 하는 것(목적·항목·보유 기간). 처리방침 제1~3조의 요약 */
export const PRIVACY_SUMMARY = [
  ["목적", "교사 회원 가입과 본인 확인, 교사 인증, 수업 서비스 제공(학생 초대·앱 바구니·앱 사용), 소속 학교를 등록한 경우 같은 학교 확인과 앱의 학교 단위 순위, 할 일 콩이 폰 메모·동기화·그룹(켠 경우), 부정 이용 방지, 문의 응대"],
  ["항목", "카카오·구글 계정의 식별값과 이름(닉네임)·이메일(로그인 서비스가 주는 경우), 교사 인증 메일 주소, 이용 기록(설정·앱 사용·만든 활동), 소속 학교(선택: 나이스 학교 코드·이름·지역, 고른 경우 학교 별명)와 우리 반 별명(선택) — 학교 순위 앱에서 다른 학교에 학교 이름 또는 별명과 학급 이름(반 별명 포함)이 보일 수 있음, 선생님 이름은 안 보임, 앱 요청·오류 신고에 쓴 글, 할 일 콩이를 연결한 경우 연결 기기 이름·마지막 사용 시각과 잠근 할 일·메모, 그룹에 들어간 경우 그룹 구성원 정보와 잠근 그룹 일정(쌤허브도 내용을 읽을 수 없음, 학생 명단은 올리지 않음). 선생님이 입력하는 학생 명단(학년·반·번호)과 학생이 고른 별명, 수업 활동 내용. 학생 실명은 서버에 저장하지 않고 선생님 컴퓨터(선생님이 고르면 그 반 교실 태블릿)에만 저장"],
  ["보유 기간", "탈퇴할 때까지(탈퇴하면 바로 파기). 소속 학교·반 별명은 지우거나 바꿀 때까지. 학생 명단은 학년 말(3월 1일)에 지난 학년 것을 자동으로 지움. 할 일 콩이 폰 메모는 PC 가 가져가면 바로(늦어도 30일), 1년 쓰지 않은 기기 연결은 자동으로 지움. 콩이 그룹 정보는 그룹에서 나가면 바로 지움. 법령에 따라 보존해야 하는 경우에는 그 기간"],
];

/**
 * 동의 상자를 만든다. { el, checkbox } 를 돌려준다. 체크해야 로그인·계속을 진행한다(진행 판단은 화면이 한다).
 * @param {object} o
 * @param {string} [o.id]  체크 칸 id(한 화면에 하나)
 */
export function consentBox({ id = "privacy-agree" } = {}) {
  const checkbox = h("input", { type: "checkbox", id, required: true, "aria-describedby": `${id}-desc` });
  const el = h("div", { class: "ss-consent" },
    h("dl", { class: "ss-consent__list", id: `${id}-desc` }, PRIVACY_SUMMARY.flatMap(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })])),
    h("p", { class: "ss-consent__note", text: "동의하지 않을 수 있어요. 다만 동의하지 않으면 교사로 가입하거나 이용할 수 없어요." }),
    h("p", { class: "ss-consent__note" }, h("a", { href: PATHS.privacy, target: "_blank", rel: "noopener", text: "개인정보처리방침 전체 보기" })),
    h("label", { class: "ss-check ss-consent__check", for: id }, checkbox, h("span", { text: "[필수] 개인정보 수집·이용에 동의해요" })));
  return { el, checkbox };
}
