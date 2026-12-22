import { parse } from "@babel/parser";
import fs from "node:fs";
import path from "node:path";
const persian = /[\u0600-\u06FF]/;
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx?|tsx?)$/.test(e.name) && !e.name.includes(".test.") && e.name !== "i18n.ts" && e.name !== "combo_management.jsx") files.push(f); } }
walk("src");
const out = {};
for (const file of files.sort()) {
  const src = fs.readFileSync(file, "utf8");
  const ast = parse(src, { sourceType: "module", plugins: ["jsx", "typescript"], errorRecovery: true });
  const visit = (node, parent, key) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(n => visit(n, parent, key)); return; }
    if (node.type === "StringLiteral" && persian.test(node.value) && parent && parent.type === "ObjectProperty" && key === "value") {
      const k = parent.key.name || parent.key.value;
      out[file] = out[file] || [];
      out[file].push(`${node.loc.start.line}:${k}=${node.value.slice(0, 25)}`);
    }
    for (const k of Object.keys(node)) { if (["loc", "start", "end", "extra"].includes(k)) continue; visit(node[k], node, k); }
  };
  visit(ast, null, null);
}
for (const [f, rows] of Object.entries(out)) console.log(f, rows.length, rows.slice(0, 12).join(" | "));
