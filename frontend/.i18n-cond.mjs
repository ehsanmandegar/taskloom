import { parse } from '@babel/parser';
import fs from 'node:fs';
import path from 'node:path';

const persian = /[\u0600-\u06FF]/;
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(jsx?|tsx?)$/.test(entry.name) && !entry.name.includes('.test.') && entry.name !== 'i18n.ts') files.push(full);
  }
}
walk('src');

let count = 0;
const rows = [];
for (const file of files.sort()) {
  const src = fs.readFileSync(file, 'utf8');
  let ast;
  try { ast = parse(src, {sourceType: 'module', plugins: ['jsx', 'typescript'], errorRecovery: true}); }
  catch { continue; }
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'ConditionalExpression') {
      const slice = src.slice(node.consequent.start, node.consequent.end);
      const other = src.slice(node.alternate.start, node.alternate.end);
      if (persian.test(slice) || persian.test(other)) {
        count++;
        rows.push({file, line: node.loc.start.line, test: src.slice(node.test.start, node.test.end), cons: slice, alt: other});
      }
    }
    for (const key of Object.keys(node)) {
      if (['loc','start','end','extra'].includes(key)) continue;
      visit(node[key]);
    }
  };
  visit(ast);
}
console.log('conditional persian:', count);
for (const r of rows.slice(0, 60)) console.log(`${r.file}:${r.line} | test=${r.test} | cons=${r.cons.slice(0,90)} | alt=${r.alt.slice(0,90)}`);
