import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { readHwpxTables, tablesFromXml } from "./hwpx.js";
import { tablesToItems } from "./quiz-import.js";

/** 아주 작은 zip 만들기(시험용) */
function zip(files) {
  const enc = new TextEncoder(), locals = [], cents = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const nm = enc.encode(name), raw = enc.encode(text), data = deflateRawSync(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, data); cents.push(ch, nm); off += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(cents), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(cents.length / 2, 8); e.writeUInt16LE(cents.length / 2, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, e]));
}
const cell = (...ps) => `<hp:tc><hp:subList>${ps.map((p) => `<hp:p><hp:run><hp:t>${p}</hp:t></hp:run></hp:p>`).join("")}</hp:subList></hp:tc>`;
const row = (...cs) => `<hp:tr>${cs.map((c) => (Array.isArray(c) ? cell(...c) : cell(c))).join("")}</hp:tr>`;
const sec = (body) => `<?xml version="1.0"?><hs:sec xmlns:hp="x"><hp:p><hp:run><hp:t>머리말 글</hp:t></hp:run></hp:p>${body}</hs:sec>`;

test("tablesFromXml: 칸 글자, 문단은 빈칸으로, 기호 풀기, 안쪽 표는 바깥 칸에", () => {
  const xml = sec(`<hp:tbl>${row("종류", "문제", "정답")}${row("단답", ["두 줄", "문제 &amp; &lt;b&gt;"], "답")}${row("단답", `x<hp:tbl>${row("안쪽")}</hp:tbl>`, "y")}</hp:tbl>`);
  const t = tablesFromXml(xml);
  assert.equal(t.length, 1);
  assert.deepEqual(t[0][1], ["단답", "두 줄 문제 & <b>", "답"]);
  assert.equal(t[0].length, 3);
});

test("readHwpxTables + tablesToItems: 제목 줄 있는 표만, 두 쪽(section)", async () => {
  const head = row("종류", "문제", "보기1", "보기2", "보기3", "보기4", "보기5", "정답");
  const buf = zip({
    "mimetype": "application/hwp+zip",
    "Contents/section0.xml": sec(`<hp:tbl>${row("학년", "5학년")}</hp:tbl><hp:tbl>${head}${row("단답", "가장 높은 산은?", "", "", "", "", "", "백두산|백두")}${row("OX", "독도는 동해에", "", "", "", "", "", "O")}</hp:tbl>`),
    "Contents/section1.xml": sec(`<hp:tbl>${head}${row("객관식", "수도는?", "부산", "서울", "", "", "", "2")}${row("OX", "틀린 것", "", "", "", "", "", "세모")}</hp:tbl>`),
  });
  const tables = await readHwpxTables(buf);
  assert.equal(tables.length, 3);
  const { items, problems } = tablesToItems(tables);
  assert.deepEqual(items.map((i) => i.kind), ["short", "ox", "choice"]);
  assert.deepEqual(items[2].answers, ["서울"]);
  assert.equal(problems.length, 1);
  assert.match(problems[0].msg, /^표 2: /);
});

test("hwpx 가 아니면 오류, 표가 없으면 안내", async () => {
  await assert.rejects(readHwpxTables(new Uint8Array([1, 2, 3])));
  assert.match(tablesToItems([]).problems[0].msg, /표로 된 문제/);
});
