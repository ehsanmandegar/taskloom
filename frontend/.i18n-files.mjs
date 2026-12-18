import fs from "node:fs";
import path from "node:path";
const scan = JSON.parse(fs.readFileSync(".i18n-scan.json", "utf8"));
const counts = {};
for (const r of scan) { const f = r.file.replace(/^src[\\/]/, ""); counts[f] = (counts[f] || 0) + 1; }
for (const [f, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
  const src = fs.readFileSync(path.join("src", f), "utf8");
  const usesHook = /useTranslation\s*\(/.test(src);
  const mUseT = /useT\s*\(/.test(src);
  const importT = /from\s+['"]\.\/i18n['"]/.test(src) || /from\s+['"]\.\.\/i18n['"]/.test(src);
  const importsLine = src.split(/\r?\n/).filter(l => l.includes("i18n") || l.includes("translation_context")).join(" ;; ");
  const hasUseTdestr = /const\s*\{[^}]*\bt\b[^}]*\}\s*=\s*useTranslation/.test(src);
  console.log(String(n).padStart(4), f.padEnd(32), "hook:" + (usesHook ? "Y" : "n"), "useT:" + (mUseT ? "Y" : "n"), "i18nImp:" + (importT ? "Y" : "n"), "destrT:" + (hasUseTdestr ? "Y" : "n"));
  console.log("      ", importsLine);
}
