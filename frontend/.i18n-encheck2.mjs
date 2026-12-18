import fs from "node:fs";
const src = fs.readFileSync("src/i18n.ts", "utf8");
const parse = part => { const o = {}; for (const m of part.matchAll(/^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)) o[m[1]] = JSON.parse('"' + m[2] + '"'); return o; };
const en = parse(src.slice(0, src.indexOf("const fa"))), fa = parse(src.slice(src.indexOf("const fa")));
for (const k of ["seconds","minutes","hours","and","second","minute","hour","risk_low","risk_medium","risk_high"]) console.log(k, "=>", JSON.stringify(en[k]), JSON.stringify(fa[k]));
