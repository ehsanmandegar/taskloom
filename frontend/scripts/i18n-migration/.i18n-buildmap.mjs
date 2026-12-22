import fs from "node:fs";
const files = [".i18n-map-1.txt", ".i18n-map-2.txt", ".i18n-map-3.txt", ".i18n-map-4.txt", ".i18n-map-5.txt"];
let all = [];
for (const f of files) {
  let txt = fs.readFileSync(f, "utf8");
  txt = txt.replace(/\uFEFF/g, "");
  // fix map-1 T0119 literal newline
  txt = txt.replace("T0119|main_final_approve_confirm|Final approval for task {0}?\nBranch {1} will be merged into develop.", "T0119|main_final_approve_confirm|Final approval for task {0}?\\nBranch {1} will be merged into develop.");
  const lines = txt.split(/\r?\n/).filter(l => l.trim());
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split("|");
    if (parts.length !== 3 || !/^T\d{4}$/.test(parts[0])) {
      console.log("BAD LINE", f, i + 1, JSON.stringify(lines[i]).slice(0, 200));
      continue;
    }
    all.push({ id: parts[0], key: parts[1], en: parts[2].replace(/\\n/g, "\n") });
  }
}
console.log("total", all.length);
const ids = all.map(x => x.id);
const missing = [];
for (let n = 1; n <= 737; n++) { const id = "T" + String(n).padStart(4, "0"); if (!ids.includes(id)) missing.push(id); }
console.log("missing", missing.join(","));
const dupIds = ids.filter((x, i) => ids.indexOf(x) !== i);
console.log("dupIds", dupIds.join(","));
const keyMap = {};
for (const x of all) { if (keyMap[x.key] && keyMap[x.key] !== x.en) console.log("KEY COLLISION", x.key, JSON.stringify(keyMap[x.key]), JSON.stringify(x.en)); keyMap[x.key] = x.en; }
const dupKeys = Object.entries(all.reduce((a, x) => { a[x.key] = (a[x.key] || 0) + 1; return a; }, {})).filter(([, n]) => n > 1);
console.log("dupKeys", JSON.stringify(dupKeys));
console.log(JSON.stringify(all.slice(-1)));
fs.writeFileSync(".i18n-map.json", JSON.stringify(all, null, 1));
