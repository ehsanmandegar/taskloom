import { parse } from "@babel/parser";
import fs from "node:fs";
import path from "node:path";
const persian = /[\u0600-\u06FF]/;
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx?|tsx?)$/.test(e.name) && !e.name.includes(".test.") && e.name !== "i18n.ts" && e.name !== "combo_management.jsx") files.push(f); } }
walk("src");
const types = {};
for (const file of files.sort()) {
  const src = fs.readFileSync(file, "utf8");
  const ast = parse(src, { sourceType: "module", plugins: ["jsx", "typescript"], errorRecovery: true });
  const visit = (node, parent, key) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(n => visit(n, parent, key)); return; }
    if (node.type === "StringLiteral" && persian.test(node.value)) {
      let kind = parent ? parent.type : "none";
      if (parent && parent.type === "ObjectProperty" && key === "key" && !parent.computed) kind = "OBJECT_KEY";
      if (parent && parent.type === "JSXAttribute") kind = "JSX_ATTR_RAW";
      if (parent && (parent.type === "BinaryExpression" || parent.type === "SwitchCase") ) kind = "COMPARE:" + parent.operator;
      types[kind] = (types[kind] || 0) + 1;
      if (["OBJECT_KEY", "JSX_ATTR_RAW", "COMPARE:==="].includes(kind)) console.log(kind, file, node.loc.start.line, JSON.stringify(node.value).slice(0, 80));
    }
    if (node.type === "TemplateLiteral" && persian.test(node.quasis.map(q => q.value.cooked ?? q.value.raw).join(""))) {
      types["TPL_PARENT:" + (parent ? parent.type : "none")] = (types["TPL_PARENT:" + (parent ? parent.type : "none")] || 0) + 1;
    }
    for (const k of Object.keys(node)) { if (["loc", "start", "end", "extra"].includes(k)) continue; visit(node[k], node, k); }
  };
  visit(ast, null, null);
}
console.log(types);
