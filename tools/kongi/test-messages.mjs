// 시험 메시지(test-messages/*.txt)를 콩이 파서에 넣어 결과를 본다: node tools/kongi/test-messages.mjs
import { suggestTodo } from "./deadline.mjs"; import fs from "fs"; import path from "path";
const dir = new URL("./test-messages/", import.meta.url).pathname;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".txt")).sort()) {
  const r = suggestTodo(fs.readFileSync(path.join(dir, f), "utf8"), new Date("2026-12-08T10:00"));
  console.log(`\n${f} [${r.kind}${r.plan ? " " + r.plan : ""}] ${r.title} | ${r.due} ${r.time || ""}${r.past ? " (지남)" : ""} | ${r.place || ""}`);
  if (r.memo) console.log("  메모: " + r.memo.replace(/\n/g, " / "));
  if (r.steps && r.steps.length) console.log("  단계: " + r.steps.map((q) => q.title + " " + q.due).join(" / "));
  if (r.requests.length) console.log("  할 일: " + r.requests.map((q) => q.task + (q.due ? " " + q.due : "")).join(" / "));
}
