import fs from "node:fs";
const d = JSON.parse(fs.readFileSync(".i18n-untranslated.json", "utf8"));
const src = fs.readFileSync("src/i18n.ts", "utf8");
const faPart = src.slice(src.indexOf("const fa"));
const faMap = {};
for (const m of faPart.matchAll(/^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)) { faMap[m[1]] = JSON.parse('"' + m[2] + '"'); }
let mismatch = 0;
for (const m of d.matched) {
  const val = faMap[m.key];
  if (val !== m.fa) { mismatch++; console.log("MISMATCH", m.key, JSON.stringify(m.fa), "!=", JSON.stringify(val)); }
}
console.log("total matched", d.matched.length, "mismatch", mismatch);
