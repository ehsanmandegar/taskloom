import fs from "node:fs";
const units = JSON.parse(fs.readFileSync(".i18n-units.json", "utf8")).units;
for (const u of units) {
  if (u.files.some(f => f.file.replace(/\\/g, "/").endsWith("sdlc_automation.js"))) console.log(u.id, u.kind, u.files.map(f => f.file + ":" + f.line).join(","), JSON.stringify(u.fa).slice(0, 60));
}
