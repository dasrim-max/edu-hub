// 앱 사용량 한도 계산 시험: node --test packages/shared/quota.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { quotaLimits, quotaLevel, reopenLabel, isQuotaBlock, PLAN_LIMITS, MSG_PER_DEVICE_MIN } from "./quota.js";

test("한도 계산: 학생·분 → 정식판 서버 함수·체험판 기기·분", () => {
  assert.deepEqual(quotaLimits({ quota_min: 16000, quota_rate: 30, trial_share: 20 }), { calls: 384000, trial: 3200 });   // 섬피스 무료 요금제
  assert.deepEqual(quotaLimits({ quota_min: 32000, quota_rate: 30, trial_share: 20 }), { calls: 768000, trial: 6400 });   // Pro 권장
  assert.deepEqual(quotaLimits({ quota_min: null, quota_rate: 30, trial_share: 20 }), { calls: 0, trial: 0 });
  assert.deepEqual(quotaLimits({ quota_min: 100, quota_rate: 5, trial_share: 0 }), { calls: 500, trial: 0 });
  assert.ok(quotaLimits({ quota_min: 16000, quota_rate: 30, trial_share: 20 }).calls < PLAN_LIMITS.free.calls);
  assert.equal(MSG_PER_DEVICE_MIN, 70);
});

test("상태·문구", () => {
  assert.equal(quotaLevel(10, 0), "");
  assert.equal(quotaLevel(79, 100), "");
  assert.equal(quotaLevel(80, 100), "warn");
  assert.equal(quotaLevel(100, 100), "over");
  assert.equal(reopenLabel("2027-01-01"), "1월 1일");
  assert.equal(reopenLabel(null), "다음 달 1일");
  assert.ok(isQuotaBlock({ error: "app_quota" }) && isQuotaBlock({ error: "app_paused" }) && !isQuotaBlock({ error: "not_allowed" }) && !isQuotaBlock(null));
});
