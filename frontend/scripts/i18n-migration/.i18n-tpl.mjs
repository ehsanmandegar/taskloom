import fs from "node:fs";
const units = JSON.parse(fs.readFileSync(".i18n-units.json", "utf8")).units;
const tpl = units.filter(u => u.kind === "Template");
console.log("template units", tpl.length);
const scan = JSON.parse(fs.readFileSync(".i18n-scan.json", "utf8"));
const exprs = new Set();
for (const r of scan) if (r.kind === "Template") for (const e of r.exprs) exprs.add(e);
console.log([...exprs].slice(0, 200).join("\n"));
