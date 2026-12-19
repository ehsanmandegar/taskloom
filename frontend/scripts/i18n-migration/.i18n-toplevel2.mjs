import { parse } from "@babel/parser";
import fs from "node:fs";
import path from "node:path";
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx|tsx|js|ts)$/.test(e.name) && !e.name.includes(".test.") && e.name !== "i18n.ts") files.push(f); } }
walk("src");
function findCalls(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) { node.forEach(n => findCalls(n, out)); return out; }
  if (["FunctionExpression", "ArrowFunctionExpression", "ObjectMethod", "ClassMethod", "FunctionDeclaration"].includes(node.type)) return out;
  if (node.type === "CallExpression" && node.callee?.type === "Identifier" && (node.callee.name === "t" || node.callee.name === "tf")) out.push(node.loc.start.line);
  for (const k of Object.keys(node)) { if (k === "loc" || k === "start" || k === "end" || k === "extra") continue; findCalls(node[k], out); }
  return out;
}
for (const file of files.sort()) {
  const src = fs.readFileSync(file, "utf8");
  let ast;
  try { ast = parse(src, { sourceType: "module", plugins: ["jsx", "typescript"] }); } catch { continue; }
  for (const node of ast.program.body) {
    const decl = node.type === "ExportNamedDeclaration" || node.type === "ExportDefaultDeclaration" ? node.declaration : node;
    if (decl?.type === "VariableDeclaration") {
      for (const d of decl.declarations) {
        if (!d.init) continue;
        const lines = findCalls(d.init);
        if (lines.length) console.log(file + ":" + d.loc.start.line + " " + (d.id?.name || "?") + " -> t() at lines " + lines.join(","));
      }
    }
  }
}