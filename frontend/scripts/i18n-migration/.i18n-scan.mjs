import { parse } from '@babel/parser';
import fs from 'node:fs';
import path from 'node:path';

const persian = /[\u0600-\u06FF]/;
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(jsx?|tsx?)$/.test(entry.name) && !entry.name.includes('.test.') && entry.name !== 'i18n.ts') files.push(full);
  }
}
walk('src');

const rows = [];
for (const file of files.sort()) {
  const src = fs.readFileSync(file, 'utf8');
  let ast;
  try {
    ast = parse(src, {sourceType: 'module', plugins: ['jsx', 'typescript'], errorRecovery: true});
  } catch (e) { console.error('PARSE FAIL', file, e.message); continue; }
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'JSXText' && persian.test(node.value) && node.value.trim()) {
      rows.push({file, line: node.loc.start.line, start: node.start, end: node.end, kind: 'JSXText', text: node.value});
    } else if (node.type === 'StringLiteral' && persian.test(node.value)) {
      rows.push({file, line: node.loc.start.line, start: node.start, end: node.end, kind: 'String', text: node.value, parent: node.__parentType || ''});
    } else if (node.type === 'TemplateLiteral' && persian.test(node.quasis.map(q => q.value.cooked ?? q.value.raw).join(''))) {
      rows.push({file, line: node.loc.start.line, start: node.start, end: node.end, kind: 'Template',
        quasis: node.quasis.map(q => q.value.cooked ?? q.value.raw),
        exprs: node.expressions.map(e => src.slice(e.start, e.end))});
    }
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra') continue;
      visit(node[key]);
    }
  };
  visit(ast);
}
const counts = {};
for (const r of rows) counts[r.file] = (counts[r.file] || 0) + 1;
console.log('TOTAL', rows.length);
for (const [f, n] of Object.entries(counts).sort((a,b)=>b[1]-a[1])) console.log(String(n).padStart(4), f);
fs.writeFileSync('.i18n-scan.json', JSON.stringify(rows, null, 1));
