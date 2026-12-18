import fs from "node:fs";
import path from "node:path";
const keys = new Set(fs.readFileSync(".i18n-keys.txt", "utf8").split(/\r?\n/).filter(Boolean));
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx?|tsx?)$/.test(e.name) && !e.name.includes(".test.")) files.push(f); } }
walk("src");
const used = new Map();
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  for (const m of src.matchAll(/\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]\s*[,)]/g)) {
    if (!used.has(m[1])) used.set(m[1], []);
    used.get(m[1]).push(f + ":" + src.slice(0, m.index).split("\n").length);
  }
  for (const m of src.matchAll(/\btf?\(\s*`([^`$]*)`/g)) {
    const k = m[1];
    console.log("TPLKEY", f, k);
  }
}
const missing = [...used.keys()].filter(k => !keys.has(k));
console.log("used keys", used.size, "missing", missing.length);
for (const k of missing) console.log("MISSING", k, used.get(k).slice(0, 3).join(","));
