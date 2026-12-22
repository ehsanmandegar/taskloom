import fs from "node:fs";
let s = fs.readFileSync(".i18n-fixdata.mjs", "utf8");
s = s.replace(`function edit(file, pairs) {
  let s = fs.readFileSync(file, "utf8");
  for (const [from, to] of pairs) {
    if (!s.includes(from)) throw new Error(file + ": anchor not found: " + JSON.stringify(from).slice(0, 120));
    s = s.replace(from, to);
  }
  fs.writeFileSync(file, s);
  console.log("updated", file);
}`,
`function applyOne(src, from, to) {
  if (src.includes(from)) return src.replace(from, to);
  const cf = from.replace(/\\n/g, "\\r\\n"), ct = to.replace(/\\n/g, "\\r\\n");
  if (src.includes(cf)) return src.replace(cf, ct);
  return null;
}
function edit(file, pairs) {
  let s = fs.readFileSync(file, "utf8");
  for (const [from, to] of pairs) {
    const next = applyOne(s, from, to);
    if (next === null) throw new Error(file + ": anchor not found: " + JSON.stringify(from).slice(0, 120));
    s = next;
  }
  fs.writeFileSync(file, s);
  console.log("updated", file);
}`);
s = s.replace(`  edit(f, [["from './i18n';", "from './i18n.ts';"]]);`, `  if (fs.readFileSync(f, "utf8").includes("from './i18n';")) edit(f, [["from './i18n';", "from './i18n.ts';"]]);`);
fs.writeFileSync(".i18n-fixdata.mjs", s);
