// 실행: node --experimental-strip-types --test supabase/functions/_shared/logic.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { checkTeacherEmail, parseAllowedDomains, verifiedByFor } from "./email.ts";
import { codeMac, generateCode, hmacHex, safeEqual } from "./code.ts";

test("허용 도메인은 통과하고 소문자로 바뀐다", () => {
  assert.deepEqual(checkTeacherEmail("Hong@KOREA.KR"), { ok: true, email: "hong@korea.kr" });
  assert.deepEqual(checkTeacherEmail("Hong.Gil-Dong@GOEDU.KR"), { ok: true, email: "hong.gil-dong@goedu.kr" });
  assert.deepEqual(checkTeacherEmail("  t1@gge.goe.go.kr "), { ok: true, email: "t1@gge.goe.go.kr" });
});

const SCHOOL = ["goedu.kr", "gge.goe.go.kr", "korea.kr"];

test("기본은 개인 메일을 포함해 모든 도메인 허용", () => {
  assert.deepEqual(checkTeacherEmail("Me@Gmail.com"), { ok: true, email: "me@gmail.com" });
  assert.deepEqual(checkTeacherEmail("t@naver.com"), { ok: true, email: "t@naver.com" });
  assert.deepEqual(checkTeacherEmail("t@sub.school.ac.kr"), { ok: true, email: "t@sub.school.ac.kr" });
});

test("허용 목록을 설정하면 우회 주소가 모두 차단된다", () => {
  for (const bad of ["a@evil-goedu.kr", "a@goedu.kr.attacker.com", "a@x.gge.goe.go.kr", "a@sub.goedu.kr",
                     "a@evil-korea.kr", "a@korea.kr.evil.com", "a@mail.korea.kr", "a@xkorea.kr", "a@evil.com", "a@xgoedu.kr"]) {
    assert.equal(checkTeacherEmail(bad, SCHOOL).ok, false, bad);
  }
  assert.equal(checkTeacherEmail("a@goedu.kr", SCHOOL).ok, true);
});

test("도메인 형식 오류 차단", () => {
  for (const bad of ["a@goedu.kr.", "a@.goedu.kr", "a@goedu", "a@go edu.kr", "a@-x.com", "a@x..com", "a@goedu.kr@evil.com", "a@도메인.kr", "a@a.b"]) {
    assert.equal(checkTeacherEmail(bad).ok, false, bad);
  }
});

test("verified_by 기록값 구분", () => {
  assert.equal(verifiedByFor("a@korea.kr"), "korea_code");
  assert.equal(verifiedByFor("a@goedu.kr"), "goedu_code");
  assert.equal(verifiedByFor("a@gge.goe.go.kr"), "goedu_code");
  assert.equal(verifiedByFor("a@gmail.com"), "email_code");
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

test("허용 목록은 설정으로 제한할 수 있고 비면 제한 없음", () => {
  assert.equal(parseAllowedDomains(undefined), null);
  assert.equal(parseAllowedDomains("  "), null);
  assert.deepEqual(parseAllowedDomains(" A.kr , b.kr "), ["a.kr", "b.kr"]);
  assert.equal(checkTeacherEmail("x@a.kr", ["a.kr"]).ok, true);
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
