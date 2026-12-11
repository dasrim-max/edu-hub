// 리눅스에서 빌드하면(wine 없이) 실행 파일 아이콘·정보를 못 넣으므로, resedit(순수 JS)로 넣는다.
const fs = require("fs"), path = require("path");
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== "win32") return;
  const ResEdit = require("resedit");
  const exe = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + ".exe");
  const data = fs.readFileSync(exe);
  const exeObj = ResEdit.NtExecutable.from(data, { ignoreCert: true });
  const r = ResEdit.NtExecutableResource.from(exeObj);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, "../build/icon.ico")));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(r.entries);
  for (const g of groups) ResEdit.Resource.IconGroupEntry.replaceIconsForResource(r.entries, g.id, g.lang, ico.icons.map((i) => i.data));
  if (!groups.length) ResEdit.Resource.IconGroupEntry.replaceIconsForResource(r.entries, 1, 1042, ico.icons.map((i) => i.data));
  const v = ctx.packager.appInfo.version.split(".").map(Number);
  const vi = ResEdit.Resource.VersionInfo.fromEntries(r.entries)[0] || ResEdit.Resource.VersionInfo.createEmpty();
  vi.setFileVersion(v[0], v[1], v[2], 0); vi.setProductVersion(v[0], v[1], v[2], 0);
  const langs = vi.getAllLanguagesForStringValues();
  const lang = langs[0] || { lang: 1033, codepage: 1200 };
  vi.setStringValues(lang, { FileDescription: "할 일 콩이", ProductName: "할 일 콩이", CompanyName: "할 일 콩이", LegalCopyright: "© 2026 할 일 콩이", OriginalFilename: path.basename(exe), InternalName: "KongiTodo", FileVersion: ctx.packager.appInfo.version, ProductVersion: ctx.packager.appInfo.version });
  vi.outputToResourceEntries(r.entries);
  r.outputResource(exeObj);
  fs.writeFileSync(exe, Buffer.from(exeObj.generate()));
  console.log("  • 아이콘·판 정보 넣음:", path.basename(exe));
};
