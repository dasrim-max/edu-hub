// 실행: node --experimental-strip-types --test supabase/functions/_shared/logic.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { checkTeacherEmail, parseAllowedDomains } from "./email.ts";
import { codeMac, generateCode, hmacHex, safeEqual } from "./code.ts";

test("허용 도메인은 통과하고 소문자로 바뀐다", () => {
  assert.deepEqual(checkTeacherEmail("Hong@KOREA.KR"), { ok: true, email: "hong@korea.kr" });
  assert.deepEqual(checkTeacherEmail("Hong.Gil-Dong@GOEDU.KR"), { ok: true, email: "hong.gil-dong@goedu.kr" });
  assert.deepEqual(checkTeacherEmail("  t1@gge.goe.go.kr "), { ok: true, email: "t1@gge.goe.go.kr" });
});

test("보안 체크리스트의 우회 주소가 모두 차단된다", () => {
  for (const bad of ["a@evil-goedu.kr", "a@goedu.kr.attacker.com", "a@x.gge.goe.go.kr", "a@sub.goedu.kr",
                     "a@goedu.kr@evil.com", "a@evil-korea.kr", "a@korea.kr.evil.com", "a@mail.korea.kr", "a@xkorea.kr", "a@evil.com", "a@GOEDU.KR.evil.com", "a@xgoedu.kr", "a@goedu.kr.", "a@.goedu.kr"]) {
    assert.equal(checkTeacherEmail(bad).ok, false, bad);
  }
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
  assert.deepEqual(parseAllowedDomains(undefined), ["goedu.kr", "gge.goe.go.kr", "korea.kr"]);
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
