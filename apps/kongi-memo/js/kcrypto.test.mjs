// 실행: node apps/kongi-memo/js/kcrypto.test.mjs — 잠그기 규칙(복구 코드 → 열쇠, 잠그고 열기, 다른 id·열쇠로 못 엶)
import assert from "node:assert/strict";
import * as K from "./kcrypto.js";
const code = K.newRecoveryCode(); assert.match(code, /^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
const k1 = await K.keyFromRecoveryCode(code), k2 = await K.keyFromRecoveryCode(code.toLowerCase().replace(/-/g, " "));
assert.equal(k1, k2); assert.ok(K.isKeyText(k1));
const c = await K.seal(k1, { title: "학년협의회", due: "2026-12-13" }, K.aadItem("t1"));
assert.match(c, /^v1\.[A-Za-z0-9_-]+$/);
assert.deepEqual(await K.open(k1, c, K.aadItem("t1")), { title: "학년협의회", due: "2026-12-13" });
await assert.rejects(K.open(k1, c, K.aadItem("t2")), "다른 id 로 못 엶");
const other = await K.keyFromRecoveryCode(K.newRecoveryCode());
await assert.rejects(K.open(other, c, K.aadItem("t1")), "다른 열쇠로 못 엶");
assert.equal(K.normalizeRecoveryCode("abcd"), null);
// 고정 값(다른 구현과 맞추기): 같은 코드 → 같은 열쇠
assert.equal(await K.keyFromRecoveryCode("0000-0000-0000-0000-0000-0000"), "KgS-C6aivThLHBxImBgzW8u3sS8lozL6GKD6D8EZYhU", "고정 값: PC 콩이 구현과 맞추는 기준");
// 그룹(2단계): 코드 → 찾기 값·그룹 열쇠, 둘은 다르고 찾기 값으로 열 수 없음
const gc = K.newGroupCode(), g1 = await K.groupFromCode(gc), g2 = await K.groupFromCode(gc.toLowerCase().replace(/-/g, ""));
assert.deepEqual(g1, g2); assert.notEqual(g1.join, g1.key); assert.ok(K.isKeyText(g1.join) && K.isKeyText(g1.key));
const gid = "99999999-0000-4000-8000-000000000001";
const gcipher = await K.seal(g1.key, { title: "학년협의회" }, K.aadGroupItem(gid, "g1"));
assert.deepEqual(await K.open(g1.key, gcipher, K.aadGroupItem(gid, "g1")), { title: "학년협의회" });
await assert.rejects(K.open(g1.join, gcipher, K.aadGroupItem(gid, "g1")), "찾기 값으로는 못 엶");
await assert.rejects(K.open(g1.key, gcipher, K.aadGroupName(gid)), "이름 자리로는 못 엶");
assert.equal(K.groupCodeFrom("https://ssamhub.com/kongi-group.html#g=" + gc.replace(/-/g, "")), gc.replace(/-/g, ""));
assert.equal(K.groupCodeFrom(gc), gc.replace(/-/g, "")); assert.equal(K.groupCodeFrom("아무 글"), null);
// 고정 값(PC 콩이 구현과 맞추는 기준, 파이썬 HKDF 로도 같은 값 확인)
assert.deepEqual(await K.groupFromCode("0000-0000-0000-0000-0000-0000"),
  { join: "KgYfnl0UEL6unA0D4b9DJWPlLSMTLjduXzVYVvtQhvo", key: "lqdPxBSkAeh94ffBz7vZhbDjuDFraxsL4P5oxrN7g0w" });
console.log("kcrypto: 통과");
