import fs from "node:fs";
const src = fs.readFileSync("src/i18n.ts", "utf8");
const parse = part => { const o = {}; for (const m of part.matchAll(/^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)) o[m[1]] = JSON.parse('"' + m[2] + '"'); return o; };
const en = parse(src.slice(0, src.indexOf("const fa")));
for (const k of ["dashboard_status_testing","dashboard_status_done","failed_count","dashboard_status_queued","pending","running","unknown","release_status_draft"]) console.log(k, JSON.stringify(en[k]));
