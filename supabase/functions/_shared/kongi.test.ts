// 실행: node --experimental-strip-types --test supabase/functions/_shared/kongi.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { checkPushItems, cleanName, deviceTokenOf, isCipher, isCode, isStamp, newToken, randomId, sha256Hex, sinceOf } from "./kongi.ts";

test("출입증은 kd1_ + 43글자, Bearer 머리글에서만 읽는다", () => {
  const t = newToken();
  assert.match(t, /^kd1_[A-Za-z0-9_-]{43}$/);
  assert.equal(deviceTokenOf(new Request("http://x", { headers: { authorization: `Bearer ${t}` } })), t);
  assert.equal(deviceTokenOf(new Request("http://x", { headers: { authorization: "Bearer eyJhbGciOi.jwt.sig" } })), null);
  assert.equal(deviceTokenOf(new Request("http://x")), null);
});

test("연결 번호는 32글자, 매번 다르다", () => {
  const a = randomId(24), b = randomId(24);
  assert.ok(isCode(a) && isCode(b) && a !== b);
  assert.equal(isCode("short"), false);
});

test("sha256 은 64글자 16진수", async () => {
  assert.equal(await sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("기기 이름 정리", () => {
  assert.equal(cleanName("  학교\nPC  ", "pc"), "학교 PC");
  assert.equal(cleanName("", "phone"), "내 폰");
  assert.equal(cleanName(null, "pc"), "내 PC");
  assert.equal(cleanName("가".repeat(60), "pc").length, 40);
});

test("잠근 글만 받는다(v1. + base64url)", () => {
  assert.ok(isCipher("v1.AbC_-9", 100));
  assert.equal(isCipher("평문", 100), false);
  assert.equal(isCipher("v1.AAAA", 5), false);
  assert.equal(isCipher("v2.AAAA", 100), false);
});

test("올리는 할 일 검사", () => {
  const now = 1_800_000_000_000;
  assert.deepEqual(checkPushItems([{ id: "a1", cipher: "v1.AA", edited_at: 5 }, { id: "b2", deleted: true, cipher: "v1.zz", edited_at: 6 }], now),
    [{ id: "a1", cipher: "v1.AA", edited_at: 5, deleted: false }, { id: "b2", cipher: null, edited_at: 6, deleted: true }]);
  assert.equal(checkPushItems([{ id: "a 1", cipher: "v1.AA", edited_at: 5 }], now), null, "id 형식");
  assert.equal(checkPushItems([{ id: "a", cipher: "v1.AA", edited_at: 5 }, { id: "a", cipher: "v1.AA", edited_at: 6 }], now), null, "같은 id 두 번");
  assert.equal(checkPushItems([{ id: "a", cipher: "글", edited_at: 5 }], now), null, "잠그지 않은 글");
  assert.equal(checkPushItems([{ id: "a", cipher: "v1.AA", edited_at: now + 2 * 86_400_000 }], now), null, "먼 미래 시각");
  assert.equal(checkPushItems("x", now), null);
  assert.equal(checkPushItems(Array.from({ length: 201 }, (_, i) => ({ id: "i" + i, cipher: "v1.A", edited_at: 1 })), now), null, "200개 넘음");
});

test("가져오기 기준은 30초 겹치고, 이어 받기 기준은 서버 시각 그대로", () => {
  assert.equal(sinceOf("2026-12-12T00:00:30.000Z"), "2026-12-12T00:00:00.000Z");
  assert.equal(sinceOf("아무거나"), null);
  assert.ok(isStamp("2026-12-12T09:00:00.123456+00:00"));
  assert.equal(isStamp("2026-12-12'); drop"), false);
});
