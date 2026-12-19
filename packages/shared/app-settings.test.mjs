import test from "node:test";
import assert from "node:assert/strict";
import { APP_SETTINGS, settingsOf, cleanSettings } from "./app-settings.js";

test("settingsOf: 없으면 기본값, 범위 밖·모르는 키는 버림", () => {
  assert.deepEqual(settingsOf("islands", null), { wrong_base_num: 8, wrong_base_choice: 10, wrong_rate_num: 0.5, wrong_rate_choice: 1, wrong_max: 15 });
  const s = settingsOf("islands", { wrong_max: 20, wrong_rate_num: 9, zz: 1 });
  assert.equal(s.wrong_max, 20); assert.equal(s.wrong_rate_num, 0.5); assert.equal("zz" in s, false);
  assert.deepEqual(settingsOf("nope", { a: 1 }), {});
});
test("cleanSettings: 빈 칸은 저장 안 함, 범위 밖은 오류", () => {
  assert.deepEqual(cleanSettings("islands", { wrong_max: "20", wrong_base_num: "" }), { ok: true, value: { wrong_max: 20 }, errors: [] });
  const r = cleanSettings("islands", { wrong_rate_num: "3", wrong_max: "abc" });
  assert.equal(r.ok, false); assert.equal(r.errors.length, 2);
});
test("칸 정의: 기본값이 범위 안", () => {
  for (const [slug, a] of Object.entries(APP_SETTINGS)) for (const f of a.fields) {
    assert.match(f.key, /^[a-z0-9_]+$/, slug); assert.ok(f.def >= f.min && f.def <= f.max, `${slug}.${f.key}`);
  }
});
