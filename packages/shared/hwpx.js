// 한글(hwpx) 파일에서 표 읽기(문제 꾸러미 가져오기, 2026-12-19). 서버에 올리지 않고 브라우저에서만 읽는다. 외부 라이브러리 없음.
//   import { readHwpxTables } from "/shared/hwpx.js";
//   const tables = await readHwpxTables(await file.arrayBuffer());   // [[["종류","문제",…], […]], …] 표마다 줄 × 칸 글자
// hwpx 는 zip 안의 XML(Contents/section0.xml …)이다. zip 은 직접 읽고(압축은 브라우저 DecompressionStream "deflate-raw"),
// XML 은 hp:tbl / hp:tr / hp:tc / hp:p / hp:t 태그만 본다. 칸 안 문단은 줄바꿈 대신 빈칸 하나로 잇는다. 표 안의 표는 바깥 칸 글자에 합친다.
// 옛 한글(.hwp)은 읽지 못한다 → 한글에서 "다른 이름으로 저장 → hwpx" 안내.

const td = new TextDecoder("utf-8");

/** zip 의 파일 목록 → { 이름: () => Promise<Uint8Array> } */
function zipEntries(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("hwpx 파일이 아니에요");
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = {};
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("hwpx 파일이 깨졌어요");
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extra = dv.getUint16(p + 30, true), note = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nameLen));
    out[name] = async () => {
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const data = u8.subarray(start, start + size);
      if (method === 0) return data;
      if (method !== 8) throw new Error("읽을 수 없는 압축이에요");
      const ds = new DecompressionStream("deflate-raw");
      return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer());
    };
    p += 46 + nameLen + extra + note;
  }
  return out;
}

const unescape = (s) => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e) =>
  e === "lt" ? "<" : e === "gt" ? ">" : e === "amp" ? "&" : e === "quot" ? '"' : e === "apos" ? "'"
    : String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));

/** section XML → 표들(맨 바깥 표만, 안쪽 표 글자는 바깥 칸에 합침) */
export function tablesFromXml(xml) {
  const tables = [];
  let depth = 0, table = null, row = null, cell = null, para = null, inT = false;
  const re = /<(\/?)([\w]+:)?(tbl|tr|tc|p|t|lineBreak|tab)\b[^>]*?(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    const [, close, , tag, self, text] = m;
    if (text != null) { if (inT && para) para.push(unescape(text)); continue; }
    if (tag === "tbl") {
      if (!close && !self) { depth++; if (depth === 1) table = []; }
      else if (close) { if (depth === 1 && table) tables.push(table), table = null; depth = Math.max(0, depth - 1); }
    } else if (depth === 1 && tag === "tr") {
      if (!close && !self) row = []; else if (close && row) { table.push(row); row = null; }
    } else if (depth === 1 && tag === "tc") {
      if (!close && !self) cell = []; else if (close && cell && row) { row.push(cell.join(" ").replace(/\s+/g, " ").trim()); cell = null; }
    } else if (tag === "p" && depth >= 1 && cell) {
      if (!close && !self) para = []; else if (close && para) { const t = para.join("").trim(); if (t) cell.push(t); para = null; }
    } else if (tag === "t") {
      inT = !close && !self;
    } else if ((tag === "lineBreak" || tag === "tab") && para && inT) para.push(" ");
  }
  return tables;
}

/** hwpx 파일 → 표들. 본문(Contents/section*.xml) 순서대로 */
export async function readHwpxTables(buf) {
  const files = zipEntries(buf);
  const secs = Object.keys(files).filter((n) => /^Contents\/section\d+\.xml$/i.test(n))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  if (!secs.length) throw new Error("hwpx 파일이 아니에요");
  const out = [];
  for (const n of secs) out.push(...tablesFromXml(td.decode(await files[n]())));
  return out;
}
