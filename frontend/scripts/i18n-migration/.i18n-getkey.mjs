import fs from "node:fs";
const src = fs.readFileSync("src/i18n.ts", "utf8");
const enStart = src.indexOf("const en");
const faStart = src.indexOf("const fa");
const enBlock = src.slice(enStart, faStart);
const faBlock = src.slice(faStart);
function parse(block) {
  const map = new Map();
  for (const line of block.split(/\r?\n/)) {
    const m = line.match(/^\s*"([^"]+)"\s*:\s*("(?:[^"\\]|\\.)*")\s*,?\s*$/);
    if (!m) continue;
    try { map.set(m[1], JSON.parse(m[2])); } catch {}
  }
  return map;
}
const en = parse(enBlock), fa = parse(faBlock);
const args = process.argv.slice(2);
if (!args.length) {
  console.log("en", en.size, "fa", fa.size);
} else {
  for (const k of args) console.log(k + "\n  EN: " + (en.get(k) ?? "<missing>") + "\n  FA: " + (fa.get(k) ?? "<missing>"));
}