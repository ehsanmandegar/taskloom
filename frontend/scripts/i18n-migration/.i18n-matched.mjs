import fs from "node:fs";
const d = JSON.parse(fs.readFileSync(".i18n-untranslated.json", "utf8"));
for (const m of d.matched) console.log(m.key + " | " + m.fa.replace(/\n/g, "\\n") + " | " + m.files.map(f => f.file.replace("src\\", "") + ":" + f.line).join(","));
