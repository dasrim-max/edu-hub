/* ===== 한글(HWPX) 양식에 학생별 제출 QR 넣기 (Windows 프로그램 전용) =====
   교사가 양식의 표 칸에 "QR" 이라고만 적어 .hwpx 로 저장 → 학급 명단 수만큼 쪽을 복사하고, 쪽마다 그 칸에 학생 QR 을 넣은 .hwpx 1개.
   - QR 안에는 "KONGI1|P|<학급 id>|<번호>" 만(이름 없음) — 영구 QR 라벨과 같아서 스캔하면 바로 체크.
   - 원본의 다른 그림(학교 로고 등)과 표는 건드리지 않는다. 구역(section)이 하나인 문서만.
   - .hwp(옛 형식)는 안 됨. 파일은 이 PC 안에서만 만든다(인터넷 없음).
   브라우저 전역 fflate(vendor/fflate.js) 또는 node 에서 require("fflate"). */
(function (root) {
  const HWPUNIT_PER_MM = 7200 / 25.4;
  const MIN_MM = 15, GOOD_MM = 20;   // QR 최소 1.5cm(실물화상기로 A4 한 장을 비출 때 읽히는 크기), 2cm 권장
  const CAP_PT = 10, CAP_LINE = 1000;  // QR 아래 글자(반·번호·이름) 10pt, 한 줄 높이(HWPUNIT, 줄 간격 100%)
  const SAFE = 200;                    // 칸 안 여유(HWPUNIT, 약 0.7mm)
  const NEED_W = 20, NEED_H = 25;      // 안내: QR 칸은 가로 2cm · 세로 2.5cm 이상(QR 1.5cm + 글자 두 줄)
  // 편집이 바뀌지 않게: QR·글자는 칸의 지금 크기 안에만 넣는다(칸을 키우지 않음). QR 이 1.5cm 보다 작아지면 만들지 않고 칸을 키우라고 안내.
  function fit(c, nLines) {
    const S = Math.floor(Math.min(c.w - SAFE, c.h - nLines * CAP_LINE - SAFE));
    const min = MIN_MM * HWPUNIT_PER_MM, cm = (u) => Math.ceil(u / HWPUNIT_PER_MM) / 10;
    return { S, ok: S >= min, qrCm: Math.floor(Math.max(0, S) / HWPUNIT_PER_MM) / 10,
      needW: cm(min + SAFE + c.mw), needH: cm(min + nLines * CAP_LINE + SAFE + c.mh) };
  }
  const xmlEsc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const CELL_RE = /<hp:tc\b(?:(?!<\/hp:tc>)[\s\S])*?<hp:run charPrIDRef="(\d+)"><hp:t>\s*QR(?:\s*코드)?\s*<\/hp:t><\/hp:run>(?:(?!<\/hp:tc>)[\s\S])*?<\/hp:tc>/i;
  const RUN_RE = /<hp:run charPrIDRef="(\d+)"><hp:t>\s*QR(?:\s*코드)?\s*<\/hp:t><\/hp:run>/i;
  const ff = () => root.fflate || (typeof require === "function" ? require("fflate") : null);
  const td = new TextDecoder(), te = new TextEncoder();
  const rid = () => String(100000000 + Math.floor(Math.random() * 1900000000));

  function err(msg) { const e = new Error(msg); e.kongi = true; return e; }
  function open(bytes) {
    let files;
    try { files = ff().unzipSync(bytes); } catch { throw err("한글 문서(.hwpx) 파일이 아니에요. 한글에서 '다른 이름으로 저장 → 한글 문서(*.hwpx)'로 저장해 주세요(.hwp 는 안 돼요)."); }
    if (!files["Contents/content.hpf"]) throw err("한글 문서(.hwpx) 파일이 아니에요.");
    const secs = Object.keys(files).filter((n) => /^Contents\/section\d+\.xml$/.test(n));
    if (secs.length !== 1) throw err("구역이 여러 개인 문서는 아직 안 돼요. 한 구역짜리 양식으로 저장해 주세요.");
    const sx = td.decode(files[secs[0]]);
    const m = sx.match(/^([\s\S]*?<hs:sec\b[^>]*>)([\s\S]*)(<\/hs:sec>\s*)$/);
    if (!m) throw err("문서 내용을 읽지 못했어요.");
    return { files, sec: secs[0], head: m[1], body: m[2], tail: m[3] };
  }
  function cellInfo(tc) {
    const sz = tc.match(/<hp:cellSz width="(\d+)" height="(\d+)"\/>/), mg = tc.match(/<hp:cellMargin left="(\d+)" right="(\d+)" top="(\d+)" bottom="(\d+)"\/>/);
    if (!sz) return null;
    const w = +sz[1] - (mg ? +mg[1] + +mg[2] : 1020), h = +sz[2] - (mg ? +mg[3] + +mg[4] : 282);
    return { w, h, mw: +sz[1] - w, mh: +sz[2] - h, wMm: +sz[1] / HWPUNIT_PER_MM, hMm: +sz[2] / HWPUNIT_PER_MM };
  }
  // 고르기만 하고 검사: QR 칸이 있는지, 크기가 얼마인지
  // 고르기만 하고 검사: QR 칸이 있는지, 지금 칸 크기에 QR(1.5cm 이상)과 글자 nLines 줄이 들어가는지
  function inspect(bytes, nLines = 2) {
    const d = open(bytes), m = d.body.match(CELL_RE);
    if (!m) throw err("양식에서 'QR' 칸을 못 찾았어요. 한글에서 QR 넣을 표 칸에 QR 이라고만 적고 다시 저장해 주세요.");
    const c = cellInfo(m[0]); if (!c) throw err("QR 칸의 크기를 읽지 못했어요.");
    const f = fit(c, nLines);
    return { w: Math.round(c.wMm) / 10, h: Math.round(c.hMm) / 10, qrCm: f.qrCm, ok: f.ok, needW: f.needW, needH: f.needH };
  }
  function picXml(bid, img, S) {
    return `<hp:pic id="${rid()}" zOrder="2" numberingType="PICTURE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" href="" groupLevel="0" instid="${rid()}" reverse="0">`
      + `<hp:offset x="0" y="0"/><hp:orgSz width="${S}" height="${S}"/><hp:curSz width="${S}" height="${S}"/><hp:flip horizontal="0" vertical="0"/>`
      + `<hp:rotationInfo angle="0" centerX="${S >> 1}" centerY="${S >> 1}" rotateimage="0"/><hp:renderingInfo><hc:transMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/>`
      + `<hc:scaMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/><hc:rotMatrix e1="1" e2="0" e3="0" e4="0" e5="1" e6="0"/></hp:renderingInfo>`
      + `<hc:img binaryItemIDRef="${bid}" bright="0" contrast="0" effect="REAL_PIC" alpha="0"/><hp:imgRect><hc:pt0 x="0" y="0"/><hc:pt1 x="${S}" y="0"/><hc:pt2 x="${S}" y="${S}"/><hc:pt3 x="0" y="${S}"/></hp:imgRect>`
      + `<hp:imgClip left="0" right="${img.w * 75}" top="0" bottom="${img.h * 75}"/><hp:inMargin left="0" right="0" top="0" bottom="0"/><hp:imgDim dimwidth="${img.w * 75}" dimheight="${img.h * 75}"/><hp:effects/>`
      + `<hp:sz width="${S}" widthRelTo="ABSOLUTE" height="${S}" heightRelTo="ABSOLUTE" protect="0"/>`
      + `<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>`
      + `<hp:outMargin left="0" right="0" top="0" bottom="0"/></hp:pic>`;
  }
  // QR 아래 글자용 글자 모양(10pt)·문단 모양(가운데, 줄 간격 110%)을 header.xml 에 하나씩 더한다
  function addStyles(d, cp, pp) {
    let h = td.decode(d.files["Contents/header.xml"]);
    const add = (list, tag, srcId, edit) => {
      const cnt = h.match(new RegExp(`<hh:${list} itemCnt="(\\d+)">`)); const src = h.match(new RegExp(`<hh:${tag} id="${srcId}"[\\s\\S]*?</hh:${tag}>`));
      if (!cnt || !src) return srcId;
      const id = +cnt[1]; h = h.replace(cnt[0], `<hh:${list} itemCnt="${id + 1}">`).replace(`</hh:${list}>`, edit(src[0].replace(`id="${srcId}"`, `id="${id}"`)) + `</hh:${list}>`);
      return String(id);
    };
    const c = add("charProperties", "charPr", cp, (x) => x.replace(/ height="\d+"/, ` height="${CAP_PT * 100}"`));
    const p = add("paraProperties", "paraPr", pp, (x) => x.replace(/<hh:align horizontal="[A-Z]+"/g, '<hh:align horizontal="CENTER"').replace(/(<hh:lineSpacing type=")[A-Z_]+(" value=")\d+"/g, '$1PERCENT$2100"').replace(/<hc:(prev|next) value="-?\d+"/g, '<hc:$1 value="0"'));
    d.files["Contents/header.xml"] = te.encode(h); return { c, p };
  }
  function putInCell(part, bid, img, lines, st) {
    const m = part.match(CELL_RE), c = cellInfo(m[0]);
    const f = fit(c, lines.length); if (!f.ok) throw err(`QR 칸이 작아요. 한글에서 칸을 가로 ${f.needW}cm · 세로 ${f.needH}cm 이상으로 키운 뒤 다시 골라 주세요.`);
    const S = f.S;
    const cap = lines.map((t) => `<hp:p id="2147483648" paraPrIDRef="${st.p}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${st.c}"><hp:t>${xmlEsc(t)}</hp:t></hp:run></hp:p>`).join("");
    const tc = m[0].replace(RUN_RE, (_, cp) => `<hp:run charPrIDRef="${cp}">${picXml(bid, img, S)}<hp:t/></hp:run>`)
      .replace(/<hp:linesegarray>[\s\S]*?<\/hp:linesegarray>/g, "")   // 줄 배치는 한글이 다시 계산
      .replace(/(<hp:p\b[^>]*?paraPrIDRef=")\d+("(?:(?!<\/hp:p>)[\s\S])*?<hp:pic\b)/, `$1${st.p}$2`)
      .replace(/<\/hp:subList>/, cap + "</hp:subList>");
    return part.slice(0, m.index) + tc + part.slice(m.index + m[0].length);
  }
  // 만들기: items = [{ no, text, lines: ["3-2 7번", "이름"] }], qrImg(text) → { bytes(PNG), w, h } (async 가능)
  async function make(bytes, items, qrImg) {
    const d = open(bytes), cm = d.body.match(CELL_RE); if (!cm) throw err("양식에서 'QR' 칸을 못 찾았어요.");
    const st = addStyles(d, cm[1], (cm[0].match(/<hp:p\b[^>]*?paraPrIDRef="(\d+)"(?:(?!<\/hp:p>)[\s\S])*?<hp:t>\s*QR/i) || [, "0"])[1]);
    let copy = d.body.replace(/<hp:secPr\b[\s\S]*?<\/hp:secPr>/g, "").replace(/<hp:ctrl>\s*<hp:colPr\b[^>]*\/>\s*<\/hp:ctrl>/g, "");
    copy = copy.replace(/<hp:p\b([^>]*?)pageBreak="0"/, '<hp:p$1pageBreak="1"');   // 학생마다 새 쪽
    const pages = [], man = [];
    for (let k = 0; k < items.length; k++) {
      const it = items[k], bid = "KQR" + String(it.no).padStart(3, "0") + "_" + k, fn = `BinData/${bid}.png`;
      const img = await qrImg(it.text); d.files[fn] = img.bytes;
      man.push(`<opf:item id="${bid}" href="${fn}" media-type="image/png" isEmbeded="1"/>`);
      let part = k ? copy.replace(/(<hp:(?:tbl|pic|rect|line|ellipse|arc|polygon|curve|container|equation|textart)\b[^>]*>)/g, (t) => t.replace(/\b(id|instid)="\d+"/g, (_, a) => `${a}="${rid()}"`)) : d.body;
      pages.push(putInCell(part, bid, img, it.lines || [], st));
    }
    d.files[d.sec] = te.encode(d.head + pages.join("") + d.tail);
    d.files["Contents/content.hpf"] = te.encode(td.decode(d.files["Contents/content.hpf"]).replace("</opf:manifest>", man.join("") + "</opf:manifest>"));
    const out = {}; out.mimetype = [d.files.mimetype || te.encode("application/hwp+zip"), { level: 0 }];   // mimetype 은 맨 앞, 압축 없이
    for (const [n, v] of Object.entries(d.files)) if (n !== "mimetype") out[n] = v;
    return ff().zipSync(out, { level: 6 });
  }
  const api = { inspect, make, MIN_MM, GOOD_MM, NEED_W, NEED_H };   // make 는 칸이 작으면 만들지 않고 오류
  if (typeof module === "object" && module.exports) module.exports = api; else root.kongiHwpx = api;
})(typeof window !== "undefined" ? window : globalThis);
