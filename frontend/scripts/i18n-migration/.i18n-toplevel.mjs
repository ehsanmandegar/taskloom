import { parse } from "@babel/parser";
import fs from "node:fs";
import path from "node:path";
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx|tsx|js|ts)$/.test(e.name) && !e.name.includes(".test.") && e.name !== "i18n.ts") files.push(f); } }
walk("src");
function hasCall(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(hasCall);
  if (node.type === "CallExpression" && node.callee?.type === "Identifier" && (node.callee.name === "t" || node.callee.name === "tf")) return true;
  for (const k of Object.keys(node)) { if (k === "loc" || k === "start" || k === "end" || k === "extra") continue; if (hasCall(node[k])) return true; }
  return false;
}
for (const file of files.sort()) {
  const src = fs.readFileSync(file, "utf8");
  let ast;
  try { ast = parse(src, { sourceType: "module", plugins: ["jsx", "typescript"] }); } catch { continue; }
  for (const node of ast.program.body) {
    if (node.type === "VariableDeclaration" && node.declarations.some(d => d.init && hasCall(d.init))) {
      // ignore lazy arrow/function wrappers that call t inside body
      const lazy = node.declarations.every(d => !d.init || ["ArrowFunctionExpression", "FunctionExpression"].includes(d.init.type));
      if (!lazy) {
        const names = node.declarations.map(d => d.id?.name || "?").join(",");
        console.log(file + ":" + node.loc.start.line + " top-level t() in " + names);
      }
    }
    if (node.type === "ExportNamedDeclaration" && node.declaration?.type === "VariableDeclaration") {
      const d = node.declaration;
      if (d.declarations.some(x => x.init && hasCall(x.init))) console.log(file + ":" + node.loc.start.line + " exported top-level t()");
    }
  }
}