import { parse } from "@babel/parser";
import fs from "node:fs";
import path from "node:path";

const units = JSON.parse(fs.readFileSync(".i18n-units.json", "utf8")).units;
const { unitKey } = JSON.parse(fs.readFileSync(".i18n-final.json", "utf8"));
const strMap = {}, jsxMap = {}, tplMap = {};
for (const u of units) {
  const key = unitKey[u.id];
  if (!key) continue;
  if (u.kind === "String" || u.kind === "Conditional") strMap[u.fa] = key;
  else if (u.kind === "JSX") jsxMap[u.fa] = key;
  else if (u.kind === "Template") tplMap[u.fa] = key;
}
const persian = /[\u0600-\u06FF]/;
const collapse = s => s.replace(/\s+/g, " ").trim();
const tplCanonical = node => {
  let out = "";
  node.quasis.forEach((q, i) => {
    out += q.value.cooked ?? q.value.raw;
    if (i < node.expressions.length) out += "{" + i + "}";
  });
  return out;
};
const simpleVal = n => {
  if (!n) return null;
  if (n.type === "StringLiteral") return n.value;
  if (n.type === "TemplateLiteral" && n.expressions.length === 0) return n.quasis[0].value.cooked ?? n.quasis[0].value.raw;
  return null;
};

const only = process.argv.slice(2).filter(a => !a.startsWith("--"));
const files = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f);
    else if (/\.(jsx?|tsx?)$/.test(e.name) && !e.name.includes(".test.") && e.name !== "i18n.ts") files.push(f);
  }
}
walk("src");
files.sort();

let totalOps = 0;
for (const file of files) {
  const rel = file.replace(/\\/g, "/");
  if (only.length && !only.some(o => rel.endsWith(o))) continue;
  let src = fs.readFileSync(file, "utf8");
  const eol = src.includes("\r\n") ? "\r\n" : "\n";
  let ast;
  try { ast = parse(src, { sourceType: "module", plugins: ["jsx", "typescript"], errorRecovery: true }); }
  catch (e) { console.log("PARSE FAIL", rel, e.message); continue; }
  if (ast.errors && ast.errors.length) console.log("PARSE ERRORS", rel, ast.errors.slice(0, 3).map(e => e.message + "@" + e.loc?.line).join("; "));

  const ops = [];
  const warnings = [];
  const visit = (node, parent, key) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach((n) => visit(n, parent, key)); return; }
    if (node.type === "ConditionalExpression") {
      const test = src.slice(node.test.start, node.test.end);
      if (/isRTL|language\s*===\s*["']fa["']/.test(test)) {
        const cv = simpleVal(node.consequent), av = simpleVal(node.alternate);
        if (cv !== null && av !== null && persian.test(cv)) {
          const k = strMap[cv] || tplMap[cv];
          if (k) { ops.push({ type: "cond", start: node.start, end: node.end, key: k }); return; }
          warnings.push("no key for conditional " + rel + ":" + node.loc.start.line + " " + JSON.stringify(cv));
          return;
        }
        if (cv !== null && av !== null && persian.test(av)) {
          warnings.push("alternate-side iranian conditional " + rel + ":" + node.loc.start.line);
        }
      }
    }
    if (node.type === "TemplateLiteral") {
      const joined = node.quasis.map(q => q.value.cooked ?? q.value.raw).join("");
      if (persian.test(joined)) {
        if (node.expressions.length === 0) {
          const val = node.quasis[0].value.cooked ?? node.quasis[0].value.raw;
          const k = strMap[val] || tplMap[val];
          if (k) { ops.push({ type: "str", start: node.start, end: node.end, key: k, jsxAttr: parent && parent.type === "JSXAttribute" }); return; }
          warnings.push("no key for tpl-string " + rel + ":" + node.loc.start.line + " " + JSON.stringify(val));
          return;
        }
        const can = tplCanonical(node);
        const k = tplMap[can];
        if (k) {
          ops.push({ type: "tpl", start: node.start, end: node.end, key: k, exprs: node.expressions.map(e => ({ start: e.start, end: e.end })) });
          node.expressions.forEach(e => visit(e, node, "expressions"));
          return;
        }
        warnings.push("no key for template " + rel + ":" + node.loc.start.line + " " + JSON.stringify(can).slice(0, 100));
        return;
      }
    }
    if (node.type === "StringLiteral" && persian.test(node.value)) {
      const k = strMap[node.value] || tplMap[node.value];
      if (k) { ops.push({ type: "str", start: node.start, end: node.end, key: k, jsxAttr: parent && parent.type === "JSXAttribute" }); }
      else warnings.push("no key for string " + rel + ":" + node.loc.start.line + " " + JSON.stringify(node.value).slice(0, 100));
      return;
    }
    if (node.type === "JSXText" && persian.test(node.value) && node.value.trim()) {
      const v = node.value;
      const k = jsxMap[collapse(v)];
      if (!k) { warnings.push("no key for jsx " + rel + ":" + node.loc.start.line + " " + JSON.stringify(collapse(v)).slice(0, 100)); return; }
      const lead = /^[ \t]*\r?\n/.test(v) ? false : /^[ \t]/.test(v);
      const trail = /[ \t]*\r?\n[ \t]*$/.test(v) ? false : /[ \t]$/.test(v);
      ops.push({ type: "jsxtext", start: node.start, end: node.end, key: k, lead, trail });
      return;
    }
    for (const k of Object.keys(node)) {
      if (["loc", "start", "end", "extra"].includes(k)) continue;
      visit(node[k], node, k);
    }
  };
  visit(ast, null, null);

  // import analysis
  const i18nSource = (s) => s === "./i18n" || s === "../i18n";
  let i18nImport = null;
  let tImported = false, tfImported = false;
  for (const n of ast.program.body) {
    if (n.type === "ImportDeclaration" && i18nSource(n.source.value)) {
      i18nImport = n;
      for (const sp of n.specifiers) {
        if (sp.type === "ImportSpecifier") {
          const nm = sp.imported.name || sp.imported.value;
          if (nm === "t") tImported = true;
          if (nm === "tf") tfImported = true;
        }
      }
    }
  }
  let hasDestructuredT = false;
  let otherT = null;
  const scanBindings = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(scanBindings); return; }
    if (node.type === "VariableDeclarator" && node.init && node.init.type === "CallExpression" && node.init.callee.type === "Identifier" && node.init.callee.name === "useTranslation") {
      if (node.id.type === "ObjectPattern" && node.id.properties.some(p => p.type === "ObjectProperty" && (p.key.name === "t" || p.key.value === "t"))) hasDestructuredT = true;
    }
    if (node.type === "VariableDeclarator" && node.id.type === "Identifier" && node.id.name === "t") otherT = "var t@" + node.loc.start.line;
    if (node.type === "FunctionDeclaration" && node.id && node.id.name === "t") otherT = "fn t@" + node.loc.start.line;
    if ((node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression")) {
      for (const p of node.params || []) {
        if (p.type === "Identifier" && p.name === "t" && !hasDestructuredT) otherT = otherT || "param t@" + node.loc.start.line;
      }
    }
    for (const k of Object.keys(node)) { if (["loc", "start", "end", "extra"].includes(k)) continue; scanBindings(node[k]); }
  };
  scanBindings(ast);

  if (!ops.length) {
    if (warnings.length) console.log("[" + rel + "] 0 ops,", warnings.length, "warnings");
    for (const w of warnings) console.log("   WARN", w);
    continue;
  }
  if (otherT) console.log("   NOTE binding named t in", rel, ":", otherT);

  const render = (op) => {
    if (op.type === "str") return op.jsxAttr ? "{t('" + op.key + "')}" : "t('" + op.key + "')";
    if (op.type === "cond") return "t('" + op.key + "')";
    if (op.type === "jsxtext") return (op.lead ? " " : "") + "{t('" + op.key + "')}" + (op.trail ? " " : "");
    if (op.type === "tpl") {
      if (!op.exprs.length) return "t('" + op.key + "')";
      const args = op.exprs.map(e => applyRange(e.start, e.end, op));
      return "tf('" + op.key + "', " + args.join(", ") + ")";
    }
    throw new Error("bad op " + op.type);
  };
  const applyRange = (start, end, selfTpl) => {
    const inside = ops.filter(o => o !== selfTpl && o.start >= start && o.end <= end).sort((a, b) => a.start - b.start);
    let res = "", pos = start, curEnd = start;
    for (const o of inside) {
      if (o.start < curEnd) continue;
      res += src.slice(pos, o.start) + render(o);
      pos = o.end; curEnd = o.end;
    }
    res += src.slice(pos, end);
    return res;
  };

  const topOps = ops.slice().sort((a, b) => a.start - b.start).filter((o, i, arr) => i === 0 || o.start >= arr[i - 1]?.end ? true : false);
  // robust top-level filter:
  const tops = [];
  let lastEnd = -1;
  for (const o of ops.slice().sort((a, b) => a.start - b.start)) {
    if (o.start < lastEnd) continue;
    tops.push(o); lastEnd = o.end;
  }

  const usedTf = tops.some(o => o.type === "tpl" && o.exprs.length) || tops.some(o => o.type === "tpl" && o.exprs.some(e => ops.some(inner => inner !== o && inner.start >= e.start && inner.end <= e.end && inner.type === "tpl" && inner.exprs.length)));
  const needT = !tImported && !hasDestructuredT;
  const needTf = usedTf && !tfImported;

  const edits = [];
  for (const o of tops) edits.push({ start: o.start, end: o.end, text: render(o) });
  // import edits
  if ((needT || needTf) && i18nImport) {
    const names = i18nImport.specifiers.filter(s => s.type === "ImportSpecifier").map(s => s.imported.name || s.imported.value);
    const newNames = [...names];
    if (needT && !newNames.includes("t")) newNames.push("t");
    if (needTf && !newNames.includes("tf")) newNames.push("tf");
    const defaults = i18nImport.specifiers.filter(s => s.type === "ImportDefaultSpecifier").map(s => s.local.name);
    const text = "import " + (defaults.length ? defaults[0] + ", " : "") + "{ " + newNames.join(", ") + " } from " + JSON.stringify(i18nImport.source.value) + ";";
    edits.push({ start: i18nImport.start, end: i18nImport.end, text });
  }
  let out = src;
  let prepend = "";
  if (needT || needTf) {
    const names = [];
    if (needT) names.push("t");
    if (needTf) names.push("tf");
    if (!i18nImport) prepend = "import { " + names.join(", ") + " } from './i18n';" + eol;
  }
  for (const e of edits.sort((a, b) => b.start - a.start)) {
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  }
  if (prepend) out = prepend + out;
  fs.writeFileSync(file, out);
  totalOps += tops.length;
  console.log("["+ rel + "] replaced", tops.length, "units; import:", needT || needTf ? (i18nImport ? "extended" : "prepended " + prepend.trim()) : "ok");
  for (const w of warnings) console.log("   WARN", w);
}
console.log("TOTAL replacements", totalOps);