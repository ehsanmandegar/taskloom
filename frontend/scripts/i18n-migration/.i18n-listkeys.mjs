import fs from "node:fs";
const src = fs.readFileSync("src/i18n.ts", "utf8");
const enBlock = src.slice(src.indexOf("const en"), src.indexOf("const fa"));
const keys = [...enBlock.matchAll(/^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)].map(m => [m[1], m[2]]);
const args = process.argv.slice(2);
const pat = new RegExp(args.join("|"), "i");
for (const [k, v] of keys) if (pat.test(k) || pat.test(v)) console.log(k + " => " + v);