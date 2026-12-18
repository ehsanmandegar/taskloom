import fs from "node:fs";
const d = JSON.parse(fs.readFileSync(".i18n-untranslated.json", "utf8"));
for (const x of d.new.filter(u => u.id >= "T0001" && u.id <= "T0025")) console.log(x.id, x.kinds.join(","), x.files.join(","), "|", x.fa);
console.log("--- matched ai_configuration");
for (const m of d.matched.filter(m => m.files.some(f => f.file.includes("ai_configuration")))) console.log(m.key, "|", m.fa, "|", m.files.map(f => f.line).join(","));
