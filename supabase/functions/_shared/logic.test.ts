// 실행: node --experimental-strip-types --test supabase/functions/_shared/logic.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { checkTeacherEmail, kindsHint, mailKindOf, parseAllowedDomains, parseEnabledKinds, resolveEnabledKinds, verifiedByFor, ALL_MAIL_KINDS, DEFAULT_MAIL_KINDS } from "./email.ts";
import { codeMac, generateCode, hmacHex, safeEqual } from "./code.ts";

test("허용 도메인은 통과하고 소문자로 바뀐다", () => {
  assert.deepEqual(checkTeacherEmail("Hong@KOREA.KR"), { ok: true, email: "hong@korea.kr", kind: "official" });
  assert.deepEqual(checkTeacherEmail("Hong.Gil-Dong@GOEDU.KR"), { ok: true, email: "hong.gil-dong@goedu.kr", kind: "official" });
  assert.deepEqual(checkTeacherEmail("  t1@gge.goe.go.kr "), { ok: true, email: "t1@gge.goe.go.kr", kind: "official" });
});

test("교육청·공무원·go.kr 메일은 통과하고 소문자로 바뀐다", () => {
  assert.deepEqual(checkTeacherEmail("Hong@KOREA.KR"), { ok: true, email: "hong@korea.kr", kind: "official" });
  assert.deepEqual(checkTeacherEmail("t@goedu.kr"), { ok: true, email: "t@goedu.kr", kind: "official" });
  assert.deepEqual(checkTeacherEmail("t@gge.goe.go.kr"), { ok: true, email: "t@gge.goe.go.kr", kind: "official" });
  assert.deepEqual(checkTeacherEmail("t@sen.go.kr"), { ok: true, email: "t@sen.go.kr", kind: "official" });
  assert.deepEqual(checkTeacherEmail("t@a.b.go.kr"), { ok: true, email: "t@a.b.go.kr", kind: "official" });
});

const OFFICIAL_ONLY = ["official"] as const;
test("공무원 메일만 켠 경우(예전 방식): 개인 메일과 우회 주소는 차단된다", () => {
  for (const bad of ["a@gmail.com", "a@naver.com", "a@evil-goedu.kr", "a@goedu.kr.attacker.com", "a@sub.goedu.kr",
                     "a@evil-korea.kr", "a@korea.kr.evil.com", "a@mail.korea.kr", "a@xkorea.kr",
                     "a@go.kr", "a@xgo.kr", "a@go.kr.evil.com", "a@evilgo.kr", "a@sen.go.kr.evil.com", "a@sen.go.kr.", "a@.go.kr", "a@sen.co.kr"]) {
    assert.equal(checkTeacherEmail(bad, undefined, [...OFFICIAL_ONLY]).ok, false, bad);
  }
});

test("도메인 형식 오류 차단", () => {
  for (const bad of ["a@goedu.kr.", "a@.goedu.kr", "a@goedu", "a@go edu.kr", "a@-x.go.kr", "a@x..go.kr", "a@goedu.kr@evil.com", "a@도메인.go.kr"]) {
    assert.equal(checkTeacherEmail(bad).ok, false, bad);
  }
});

test("verified_by 기록값 구분", () => {
  assert.equal(verifiedByFor("a@korea.kr"), "korea_code");
  assert.equal(verifiedByFor("a@goedu.kr"), "goedu_code");
  assert.equal(verifiedByFor("a@gge.goe.go.kr"), "gokr_code");
  assert.equal(verifiedByFor("a@sen.go.kr"), "gokr_code");
  assert.equal(verifiedByFor("a@gmail.com"), "google_code");
  assert.equal(verifiedByFor("a@googlemail.com"), "google_code");
  assert.equal(verifiedByFor("a@naver.com"), "email_code");
  assert.equal(verifiedByFor("a@evil-korea.kr"), "email_code");
});

test("형식 오류·별칭(+)·유니코드 위장 주소 차단", () => {
  assert.equal(checkTeacherEmail("").ok, false);
  assert.equal(checkTeacherEmail("no-at-sign").ok, false);
  assert.equal(checkTeacherEmail("a b@goedu.kr").ok, false);
  assert.equal(checkTeacherEmail("a..b@goedu.kr").ok, false);
  assert.equal(checkTeacherEmail(".a@goedu.kr").ok, false);
  assert.deepEqual(checkTeacherEmail("a+1@goedu.kr"), { ok: false, reason: "plus" });
  assert.equal(checkTeacherEmail("аdmin@goedu.kr").ok, false);       // 키릴 문자 'а'
  assert.equal(checkTeacherEmail("a@goedu.kr\n").ok, true);          // 줄바꿈은 trim으로 제거되어 정상 주소가 됨
  assert.equal(checkTeacherEmail("a@go\nedu.kr").ok, false);
});

test("허용 목록은 설정으로 바꿀 수 있고 비면 기본값", () => {
  assert.deepEqual(parseAllowedDomains(undefined), ["goedu.kr", "korea.kr", "*.go.kr"]);
  assert.deepEqual(parseAllowedDomains(" A.kr , *.b.kr "), ["a.kr", "*.b.kr"]);
  assert.equal(checkTeacherEmail("x@a.kr", ["a.kr"]).ok, true);
  assert.equal(checkTeacherEmail("x@c.b.kr", ["*.b.kr"]).ok, true);
  assert.equal(checkTeacherEmail("x@b.kr", ["*.b.kr"], ["official"]).ok, false);   // 공무원 메일만 켠 경우 목록 밖은 거절
  assert.equal((checkTeacherEmail("x@b.kr", ["*.b.kr"]) as { kind: string }).kind, "general");   // 세 종류를 켜면 일반 메일로 허용
});

test("코드는 6자리 숫자이고 편향 없이 넓게 퍼진다", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const c = generateCode();
    assert.match(c, /^\d{6}$/);
    seen.add(c);
  }
  assert.ok(seen.size > 1900);
});

test("HMAC는 사용자·주소·코드에 묶인다", async () => {
  const k = "test-key";
  const base = await codeMac(k, "u1", "a@goedu.kr", "123456");
  assert.match(base, /^[0-9a-f]{64}$/);
  assert.equal(base, await codeMac(k, "u1", "a@goedu.kr", "123456"));
  assert.notEqual(base, await codeMac(k, "u2", "a@goedu.kr", "123456"));
  assert.notEqual(base, await codeMac(k, "u1", "b@goedu.kr", "123456"));
  assert.notEqual(base, await codeMac(k, "u1", "a@goedu.kr", "123457"));
  assert.notEqual(base, await codeMac("other-key", "u1", "a@goedu.kr", "123456"));
  assert.equal(await hmacHex("key", "The quick brown fox jumps over the lazy dog"),
    "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");  // HMAC-SHA256 표준 시험값
});

test("safeEqual", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false);
});

import { APP_ENTRY_ID, contentIdsFor } from "./student.ts";

test("콘텐츠 자격 번호: 기본은 하나, entry 를 켜면 앱 첫 화면 번호도 본다", () => {
  const c = "AAAAAAAA-0000-4000-8000-00000000cafe";
  assert.deepEqual(contentIdsFor(c), [c.toLowerCase()]);
  assert.deepEqual(contentIdsFor(c, true), [c.toLowerCase(), APP_ENTRY_ID]);
  assert.deepEqual(contentIdsFor(APP_ENTRY_ID, true), [APP_ENTRY_ID]);
  assert.equal(APP_ENTRY_ID, "00000000-0000-4000-8000-00000000a99a");
});

test("기본은 공무원·학교 메일만, 관리자가 켜면 구글·일반 메일도 허용된다", () => {
  assert.deepEqual(ALL_MAIL_KINDS, ["official", "google", "general"]);
  assert.deepEqual(DEFAULT_MAIL_KINDS, ["official"]);
  // 기본(아무것도 켜지 않은 상태): 공무원·학교 메일만
  assert.equal(checkTeacherEmail("t@goedu.kr").ok, true);
  assert.deepEqual(checkTeacherEmail("t@gmail.com"), { ok: false, reason: "kind", kind: "google" });
  assert.deepEqual(checkTeacherEmail("t@naver.com"), { ok: false, reason: "kind", kind: "general" });
  // 세 종류를 모두 켠 경우
  assert.deepEqual(checkTeacherEmail("t@gmail.com", undefined, ALL_MAIL_KINDS), { ok: true, email: "t@gmail.com", kind: "google" });
  assert.deepEqual(checkTeacherEmail("t@naver.com", undefined, ALL_MAIL_KINDS), { ok: true, email: "t@naver.com", kind: "general" });
  assert.deepEqual(checkTeacherEmail("t@my-school.example.org", undefined, ALL_MAIL_KINDS), { ok: true, email: "t@my-school.example.org", kind: "general" });
});

test("구글 메일은 점(.)·googlemail.com 이 같은 편지함이라 하나로 맞춘다", () => {
  assert.equal((checkTeacherEmail("A.b.C@Gmail.com", undefined, ALL_MAIL_KINDS) as { email: string }).email, "abc@gmail.com");
  assert.equal((checkTeacherEmail("a.b@googlemail.com", undefined, ALL_MAIL_KINDS) as { email: string }).email, "ab@gmail.com");
  assert.equal(checkTeacherEmail("a+x@gmail.com", undefined, ALL_MAIL_KINDS).ok, false);   // + 별칭은 그대로 차단
  assert.equal((checkTeacherEmail("a.b@goedu.kr") as { email: string }).email, "a.b@goedu.kr");   // 다른 도메인은 점을 그대로 둔다
});

test("위장 도메인은 official 이 아니라 general 로 분류된다", () => {
  for (const d of ["evil-goedu.kr", "goedu.kr.attacker.com", "sub.goedu.kr", "evil-korea.kr", "korea.kr.evil.com", "mail.korea.kr", "xgo.kr", "go.kr", "sen.go.kr.evil.com"]) {
    assert.equal(mailKindOf(d), "general", d);
  }
  assert.equal(mailKindOf("sen.go.kr"), "official");
  assert.equal(mailKindOf("gge.goe.go.kr"), "official");
  assert.equal(mailKindOf("gmail.com"), "google");
});

test("켜진 종류만 허용: 관리자가 나중에 일반·구글 메일을 끌 수 있다", () => {
  assert.deepEqual(checkTeacherEmail("t@gmail.com", undefined, ["official", "general"]), { ok: false, reason: "kind", kind: "google" });
  assert.deepEqual(checkTeacherEmail("t@naver.com", undefined, ["official", "google"]), { ok: false, reason: "kind", kind: "general" });
  assert.equal(checkTeacherEmail("t@goedu.kr", undefined, ["official"]).ok, true);
  assert.equal(checkTeacherEmail("t@naver.com", undefined, ["general"]).ok, true);
  assert.equal(checkTeacherEmail("t@goedu.kr", undefined, ["general"]).ok, false);   // official 이 꺼져 있으면 공무원 메일도 거절
});

test("ENABLED_MAIL_KINDS 설정 읽기: 비면 기본(공무원·학교만), 모르는 값은 무시", () => {
  assert.deepEqual(parseEnabledKinds(undefined), ["official"]);
  assert.deepEqual(parseEnabledKinds(""), ["official"]);
  assert.deepEqual(parseEnabledKinds("official,google,general"), ["official", "google", "general"]);
  assert.deepEqual(parseEnabledKinds(" Official , GOOGLE "), ["official", "google"]);
  assert.deepEqual(parseEnabledKinds("official,official"), ["official"]);
  assert.deepEqual(parseEnabledKinds("foo,bar"), ["official"]);
});

test("거절 안내 문구는 켜진 종류에 맞춘다", () => {
  assert.match(kindsHint(["official", "google", "general"]), /모두 쓸 수 있습니다/);
  assert.match(kindsHint(["official"]), /^공무원·학교 메일\(@goedu\.kr, @korea\.kr, @○○\.go\.kr\)로만 인증할 수 있습니다\.$/);
  assert.match(kindsHint(["official", "google"]), /공무원·학교 메일.*구글 메일.*로만/);
});

test("켜진 메일 종류: 관리자 저장값 > 서버 비밀 > 기본(공무원·학교만)", () => {
  assert.deepEqual(resolveEnabledKinds(null, undefined), ["official"]);
  assert.deepEqual(resolveEnabledKinds(undefined, "official,google"), ["official", "google"]);   // 관리자 값이 없으면 서버 비밀
  assert.deepEqual(resolveEnabledKinds("official,google", "official"), ["official", "google"]); // 관리자 값이 있으면 서버 비밀보다 우선
  assert.deepEqual(resolveEnabledKinds("", "official,google"), ["official", "google"]);       // 빈 값은 없는 것으로
  assert.deepEqual(resolveEnabledKinds("   ", undefined), ["official"]);
  assert.deepEqual(resolveEnabledKinds("official,google,general", undefined), ["official", "google", "general"]);   // 관리자가 모두 허용
});

test("관리자 설정에서는 공무원·학교 메일을 끌 수 없다(항상 포함)", () => {
  assert.deepEqual(resolveEnabledKinds("general", undefined), ["official", "general"]);
  assert.deepEqual(resolveEnabledKinds("google", "official"), ["official", "google"]);
  assert.equal(checkTeacherEmail("t@goedu.kr", undefined, resolveEnabledKinds("general", undefined)).ok, true);
});
