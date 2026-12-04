// 실행: node --test packages/shared/util.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { isSafeRelativePath, sanitizeNext, studentLink, normName, parseCsv, rosterFromRows, normJoinCode, isUuid, isSlug, classifyState, idlePhase, validateActivity, versionLabel, appHomeHref } from "./util.js";

test("next/url 은 사이트 안 경로만 허용한다", () => {
  for (const ok of ["/", "/sample/", "/games/weather?x=1#a", "/padlet/board/3"]) assert.equal(isSafeRelativePath(ok), true, ok);
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "evil", "", "/a b", "/a\nb", "/\tx", null, undefined, 5, "/" + "a".repeat(600)])
    assert.equal(isSafeRelativePath(bad), false, String(bad));
  assert.equal(sanitizeNext("//evil.com"), "/");
  assert.equal(sanitizeNext("/ok", "/x"), "/ok");
  assert.equal(sanitizeNext("bad", "/x"), "/x");
});

test("학생 링크는 토큰을 # 뒤에 둔다", () => {
  assert.equal(studentLink("https://a.b", "abc123"), "https://a.b/join.html#t=abc123");
  assert.equal(studentLink("https://a.b", "a b&c"), "https://a.b/join.html#t=a%20b%26c");
});

test("uuid·slug 검사", () => {
  assert.equal(isUuid("123e4567-e89b-12d3-a456-426614174000"), true);
  assert.equal(isUuid("123"), false);
  assert.equal(isSlug("weather"), true);
  assert.equal(isSlug("Weather"), false);
  assert.equal(isSlug("a/b"), false);
  assert.equal(isSlug("-a"), false);
});

test("상태 분류", () => {
  assert.equal(classifyState(null, null), "signed_out");
  assert.equal(classifyState({}, null), "no_profile");
  assert.equal(classifyState({}, { teacher_status: "unverified" }), "unverified");
  assert.equal(classifyState({}, { teacher_status: "verified" }), "verified");
  assert.equal(classifyState({}, { teacher_status: "suspended" }), "suspended");
});

test("자동 로그아웃 단계", () => {
  const T = 20 * 60e3, W = 60e3;
  assert.equal(idlePhase(0, T, W), "active");
  assert.equal(idlePhase(T - W - 1, T, W), "active");
  assert.equal(idlePhase(T - W, T, W), "warn");
  assert.equal(idlePhase(T - 1, T, W), "warn");
  assert.equal(idlePhase(T, T, W), "expired");
});

test("활동 기록 입력 검사", () => {
  const ok = { appSlug: "padlet", contentId: "123e4567-e89b-12d3-a456-426614174000", title: "모둠 보드", url: "/padlet/b/1" };
  assert.equal(validateActivity(ok), null);
  assert.ok(validateActivity({ ...ok, url: "https://evil.com" }));
  assert.ok(validateActivity({ ...ok, url: "//evil.com" }));
  assert.ok(validateActivity({ ...ok, title: "  " }));
  assert.ok(validateActivity({ ...ok, title: "가".repeat(101) }));
  assert.ok(validateActivity({ ...ok, contentId: "x" }));
});

test("이름 정규화", () => {
  assert.equal(normName("  홍  길동 "), "홍 길동");
  assert.equal(normName("\u1112\u1169\u11BC"), "홍");   // 풀어쓴 한글(NFD)을 NFC로
});

test("CSV 파싱", () => {
  assert.deepEqual(parseCsv("\uFEFF학년,반,이름\r\n3,2,\"김, 철수\"\n3,2,\"이\"\"영\"\""), [["학년","반","이름"],["3","2","김, 철수"],["3","2","이\"영\""]]);
});

test("명단 변환", () => {
  const rows = [["명단"], ["학년", "반 ", "이름", "비고"], ["3학년", "2반", " 김철수 "], ["3", "2", "김철수"], ["7", "1", "가"], ["3", "31", "나"], ["3", "2", ""], [], ["1", "1", "박영희"]];
  const r = rosterFromRows(rows);
  assert.deepEqual(r.students, [{ grade: 3, class_no: 2, name: "김철수" }, { grade: 1, class_no: 1, name: "박영희" }]);
  assert.equal(r.duplicates, 1);
  assert.deepEqual(r.errors.map((e) => e.line), [5, 6, 7]);
  assert.equal(rosterFromRows([["a", "b"]]).errors.length, 1);
  const many = [["학년", "반", "이름"], ...Array.from({ length: 5 }, (_, i) => ["1", "1", "학생" + i])];
  assert.equal(rosterFromRows(many, { maxRows: 3 }).students.length, 3);
});

test("참여 코드 정리", () => {
  assert.equal(normJoinCode("ab3-k7z"), "AB3K7Z");
  assert.equal(normJoinCode("AB1CDE"), null);   // 1 은 쓰지 않음
  assert.equal(normJoinCode("ABCDE"), null);
});

test("앱 버전 배지 글자", () => {
  assert.equal(versionLabel("1.0"), "v1.0");
  assert.equal(versionLabel(" 2.3.1 "), "v2.3.1");
  assert.equal(versionLabel("V1.2"), "v1.2");
  assert.equal(versionLabel("1.0-beta"), "v1.0-beta");
  assert.equal(versionLabel(3), "v3");
  for (const bad of ["", null, undefined, "abc", "1.0.0.0", "1.0<script>", "v", "1..0"]) assert.equal(versionLabel(bad), "", String(bad));
});

test("앱 이름표 링크 주소: 같은 사이트만, launch·flow 이어 붙이기", () => {
  const cur = "https://ssamhub.com/moaboard/board.html?id=1&launch=hub&flow=f9";
  assert.equal(appHomeHref("./", cur), "/moaboard/?launch=hub&flow=f9");
  assert.equal(appHomeHref("/moaboard/", "https://ssamhub.com/moaboard/b.html?launch=hub"), "/moaboard/?launch=hub");
  assert.equal(appHomeHref("./list.html?tab=2", "https://ssamhub.com/moaboard/b.html"), "/moaboard/list.html?tab=2");
  assert.equal(appHomeHref("./?launch=hub", cur), "/moaboard/?launch=hub&flow=f9");
  for (const bad of ["https://evil.com/", "//evil.com", "javascript:alert(1)", "", "   ", null, 5, "./a b", "\\evil"]) assert.equal(appHomeHref(bad, cur), null, String(bad));
});

import { interpretStudentResponse, studentContentId, detectRole, pickPlan, mailKindsHint, privacyState, isPrivacyVersion } from "./util.js";

test("학생 서버 응답 해석: 성공·401·403·네트워크·서버 문구", () => {
  assert.deepEqual(interpretStudentResponse({ status: 200, data: { ok: true, n: 1 } }), { ok: true, data: { ok: true, n: 1 } });
  const e401 = interpretStudentResponse({ status: 401, data: { error: "session_expired", message: "입장 시간이 끝났어요. 다시 들어와 주세요." } });
  assert.equal(e401.ok, false); assert.equal(e401.expired, true); assert.equal(e401.error.code, "session_expired");
  const e403 = interpretStudentResponse({ status: 403, data: { error: "not_allowed", message: "서버가 준 문구" } });
  assert.equal(e403.error.message, "서버가 준 문구"); assert.equal(e403.expired, false);
  assert.equal(interpretStudentResponse({ status: 403, data: { error: "not_allowed" } }).error.message, "이 활동은 지금 참여할 수 없어요. 선생님께 확인해 주세요.");
  const net = interpretStudentResponse({ status: 0, data: { error: "network", message: "인터넷 연결을 확인해 주세요." } });
  assert.equal(net.error.code, "network"); assert.equal(net.expired, false);
  assert.equal(interpretStudentResponse({ status: 200, data: { error: "x" } }).ok, false);   // 200 이어도 error 가 있으면 실패
  assert.equal(interpretStudentResponse({ status: 500, data: null }).error.code, "failed");
  assert.equal(interpretStudentResponse(undefined).ok, false);
});

test("학생 콘텐츠 번호: 올바른 번호만, 아니면 앱 첫 화면 번호", () => {
  const E = "00000000-0000-4000-8000-00000000a99a";
  assert.equal(studentContentId("?as=student", E), E);
  assert.equal(studentContentId("?as=student&c=zzz", E), E);
  assert.equal(studentContentId("?as=student&c=AAAAAAAA-0000-4000-8000-00000000CAFE", E), "aaaaaaaa-0000-4000-8000-00000000cafe");
});

test("앱 입구 역할 판단", () => {
  assert.equal(detectRole("?as=student&c=x"), "student");
  assert.equal(detectRole("?as=student", { guest: true }), "student");
  assert.equal(detectRole("?launch=hub"), "teacher");
  assert.equal(detectRole("?flow=abc", { guest: true }), "teacher");
  assert.equal(detectRole("", { guest: true, launchedFromHub: true }), "teacher");
  assert.equal(detectRole("", { guest: true }), "guest");
  assert.equal(detectRole(""), "teacher");   // 단독 허용이 아니면 로그인으로
});

test("고르기 화면 계획", () => {
  assert.equal(pickPlan([]), "empty");
  assert.equal(pickPlan(null), "empty");
  assert.equal(pickPlan([{}]), "open");
  assert.equal(pickPlan([{}], { autoOpen: false }), "list");
  assert.equal(pickPlan([{}, {}]), "list");
});

test("인증 메일 안내 문구: 켜진 종류에 맞춘다", () => {
  assert.equal(mailKindsHint("official,google,general"), "공무원·학교 메일, 구글 메일, 일반 메일 모두 쓸 수 있어요.");
  assert.equal(mailKindsHint("official"), "공무원·학교 메일(@goedu.kr, @korea.kr, @○○.go.kr)로만 인증할 수 있어요.");
  assert.equal(mailKindsHint("official,google"), "공무원·학교 메일(@goedu.kr, @korea.kr, @○○.go.kr), 구글 메일(Gmail)로만 인증할 수 있어요.");
  assert.equal(mailKindsHint("official,general"), "공무원·학교 메일(@goedu.kr, @korea.kr, @○○.go.kr), 일반 메일로만 인증할 수 있어요.");
  assert.equal(mailKindsHint("google"), "공무원·학교 메일(@goedu.kr, @korea.kr, @○○.go.kr), 구글 메일(Gmail)로만 인증할 수 있어요.");   // official 은 항상 포함
  assert.equal(mailKindsHint(null), "");
  assert.equal(mailKindsHint(""), "");
  assert.equal(mailKindsHint("foo"), "");
});

test("개인정보 동의 상태: 기록 기능 없음·지금 판 동의·다시 동의 필요", () => {
  assert.equal(privacyState(null, "2026-12-03"), "off");
  assert.equal(privacyState(undefined, "2026-12-03"), "off");
  assert.equal(privacyState({ privacy_version: null, privacy_agreed_at: null }, "2026-12-03"), "needed");
  assert.equal(privacyState({ privacy_version: "2026-12-03", privacy_agreed_at: "2026-12-03T01:00:00Z" }, "2026-12-03"), "ok");
  assert.equal(privacyState({ privacy_version: "2026-12-03", privacy_agreed_at: null }, "2026-12-03"), "needed");
  assert.equal(privacyState({ privacy_version: "2026-01-01", privacy_agreed_at: "2026-01-01T00:00:00Z" }, "2026-12-03"), "needed");   // 처리방침이 바뀜
  assert.equal(isPrivacyVersion("2026-12-03"), true);
  assert.equal(isPrivacyVersion("2026-12-3"), false);
  assert.equal(isPrivacyVersion(null), false);
});

import { studentLabel, labelFor, parseNumberRoster } from "./util.js";

test("학생 이름표와 ★ 나", () => {
  assert.equal(studentLabel({ number: 7, nickname: "파란고래" }), "7번 · 파란고래");
  assert.equal(studentLabel({ number: 7, nickname: null }), "7번");
  assert.equal(studentLabel(null), "학생");
  const me = { id: "x" };
  assert.equal(labelFor({ id: "x", number: 7, nickname: "파란고래" }, me), "★ 나");
  assert.equal(labelFor({ id: "y", number: 8, nickname: "노란펭귄" }, me), "8번 · 노란펭귄");
});

test("번호, 이름 붙여 넣기(엑셀 두 열·쉼표·머리글·번호만)", () => {
  const r = parseNumberRoster("번호\t이름\n1\t김민준\n2\t 이서연 \n\n3\n4번,박지호\n2\t중복\n31\t너무큼\n가\t오류");
  assert.deepEqual(r.rows, [{ number: 1, name: "김민준" }, { number: 2, name: "이서연" }, { number: 3, name: "" }, { number: 4, name: "박지호" }]);
  assert.equal(r.duplicates, 1);
  assert.deepEqual(r.errors.map((e) => e.line), [8, 9]);
  assert.deepEqual(parseNumberRoster([["번호", "이름"], [7, "최하늘"]]).rows, [{ number: 7, name: "최하늘" }]);   // 엑셀 행
  assert.equal(parseNumberRoster("").rows.length, 0);
});
