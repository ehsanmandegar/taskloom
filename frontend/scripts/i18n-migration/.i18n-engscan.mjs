import { parse } from '@babel/parser';
import fs from 'node:fs';
import path from 'node:path';
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx|tsx)$/.test(e.name) && !e.name.includes('.test.')) files.push(f); } }
walk('src');
const attrNames = new Set(['title', 'aria-label', 'placeholder', 'alt', 'label']);
const rows = [];
for (const file of files.sort()) {
  const src = fs.readFileSync(file, 'utf8');
  let ast;
  try { ast = parse(src, { sourceType: 'module', plugins: ['jsx', 'typescript'] }); } catch { continue; }
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'JSXText' && /[A-Za-z]{2,}/.test(node.value) && node.value.trim().length > 1) {
      rows.push({file, line: node.loc.start.line, kind: 'JSXText', text: node.value.trim()});
    }
    if (node.type === 'JSXAttribute' && node.value && node.value.type === 'StringLiteral' && attrNames.has(node.name.name) && /[A-Za-z]{2,}/.test(node.value.value)) {
      rows.push({file, line: node.loc.start.line, kind: 'attr:' + node.name.name, text: node.value.value});
    }
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra') continue;
      visit(node[key]);
    }
  };
  visit(ast);
}
console.log('TOTAL', rows.length);
const byFile = {};
for (const r of rows) (byFile[r.file] ||= []).push(r);
for (const [f, list] of Object.entries(byFile)) {
  console.log(`\n=== ${f} (${list.length}) ===`);
  for (const r of list.slice(0, 40)) console.log(`  ${r.line} [${r.kind}] ${JSON.stringify(r.text).slice(0, 90)}`);
}