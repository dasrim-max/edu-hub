// 실행: node --test packages/shared/file-rules.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { canShrink, checkFile, extOf, fitSize, formatBytes, formatUsage, jpgName, kindOf, mergePolicy, usagePercent } from "./file-rules.js";

const MB = 1024 * 1024;
const f = (name, size, type = "") => ({ name, size, type });

test("checkFile: 괜찮으면 null, 아니면 ~요 안내", () => {
  assert.equal(checkFile(f("a.JPG", 100, "image/jpeg"), "image"), null);
  assert.equal(checkFile(f("학습지.hwp", 100), "file"), null);
  assert.equal(checkFile(f("a.mp4", 50 * MB), "video"), null);
  assert.match(checkFile(f("a.png", 10 * MB + 1), "image"), /10MB까지 올릴 수 있어요\. 크기를 줄여서 다시 올려 주세요\./);
  assert.match(checkFile(f("a.exe", 1), "file"), /형식만 올릴 수 있어요/);
  assert.match(checkFile(f("a.png", 0), "image"), /빈 파일/);
  assert.match(checkFile(f("a.mp3", 1), "audio"), /사진·영상·파일 중 하나/);
  assert.match(checkFile(f("a.mp4", 1), "video", { video: false }), /올릴 수 없어요/);
  assert.match(checkFile(f("a.png", 3 * MB), "image", { image: { max: 2 * MB } }), /2MB까지/);
});

test("서버 정책과 같은 기본값", async () => {
  const p = mergePolicy();
  assert.equal(p.image.max, 10 * MB); assert.equal(p.video.max, 50 * MB); assert.equal(p.file.max, 20 * MB);
  assert.deepEqual(p.video.exts, ["mp4", "webm", "mov", "m4v"]);
});

test("종류 짐작·확장자", () => {
  assert.equal(kindOf(f("a.heic", 1, "image/heic")), "image");
  assert.equal(kindOf(f("a.mov", 1)), "video");
  assert.equal(kindOf(f("a.pdf", 1, "application/pdf")), "file");
  assert.equal(extOf("A.WEBP"), "webp"); assert.equal(extOf("x"), "");
});

test("사진 줄이기 규칙", () => {
  assert.equal(canShrink(f("a.png", 1, "image/png")), true);
  assert.equal(canShrink(f("a.webp", 1, "image/webp")), true);
  assert.equal(canShrink(f("a.gif", 1, "image/gif")), false, "gif 는 움직임이 사라지므로 그대로");
  assert.equal(canShrink(f("a.pdf", 1, "application/pdf")), false);
  assert.deepEqual(fitSize(4000, 3000, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(fitSize(3000, 4000, 1920), { w: 1440, h: 1920 });
  assert.deepEqual(fitSize(800, 600, 1600), { w: 800, h: 600 }, "작으면 그대로");
  assert.deepEqual(fitSize(0, 10, 100), { w: 0, h: 0 });
  assert.equal(jpgName("교실 사진.PNG"), "교실 사진.jpg");
  assert.equal(jpgName("noext"), "noext.jpg");
  assert.equal(jpgName(""), "사진.jpg");
});

test("사용량 글자·비율", () => {
  assert.equal(formatBytes(0), "0B");
  assert.equal(formatBytes(800 * 1024), "800KB");
  assert.equal(formatBytes(12.4 * MB), "12MB");
  assert.equal(formatBytes(2.5 * MB), "2.5MB");
  assert.equal(formatBytes(0.4 * 1024 * MB), "410MB");
  assert.equal(formatBytes(2 * 1024 * MB), "2GB");
  assert.equal(formatBytes(1.25 * 1024 * MB), "1.3GB");
  assert.equal(formatUsage(0.4 * 1024 * MB, 2 * 1024 * MB), "0.4GB / 2GB");
  assert.equal(formatUsage(1.25 * 1024 * MB, 2 * 1024 * MB), "1.3GB / 2GB");
  assert.equal(formatUsage(35 * MB, 2 * 1024 * MB), "35MB / 2GB");
  assert.equal(formatUsage(0, 2 * 1024 * MB), "0MB / 2GB");
  assert.equal(formatUsage(600 * 1024, MB), "600KB / 1MB");
  assert.equal(usagePercent(1, 4), 25); assert.equal(usagePercent(5, 4), 100); assert.equal(usagePercent(0, 0), 100);
});
