import fs from "node:fs";
const s = fs.readFileSync("src/i18n.ts", "utf8");
const enPart = s.slice(0, s.indexOf("const fa"));
const keys = [...enPart.matchAll(/^\s*"([^"]+)":/gm)].map(m => m[1]);
console.log(keys.length);
fs.writeFileSync(".i18n-keys.txt", keys.join("\n"));
