import { parse } from '@babel/parser';
import fs from 'node:fs';
import path from 'node:path';

const src = fs.readFileSync('src/i18n.ts', 'utf8');
const ast = parse(src, { sourceType: 'module', plugins: ['typescript'] });
const catalogs = {};
for (const node of ast.program.body) {
  if (node.type === 'VariableDeclaration') {
    for (const decl of node.declarations) {
      if (decl.id.name === 'en' || decl.id.name === 'fa') {
        catalogs[decl.id.name] = new Set();
        for (const prop of decl.init.properties) {
          const key = prop.key.type === 'StringLiteral' ? prop.key.value : prop.key.name;
          catalogs[decl.id.name].add(key);
        }
      }
    }
  }
}
console.log('en keys', catalogs.en.size, 'fa keys', catalogs.fa.size);
const onlyEn = [...catalogs.en].filter(k => !catalogs.fa.has(k));
const onlyFa = [...catalogs.fa].filter(k => !catalogs.en.has(k));
console.log('onlyEn', onlyEn.length, onlyEn.slice(0, 20));
console.log('onlyFa', onlyFa.length, onlyFa.slice(0, 20));

const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx?|tsx?)$/.test(e.name) && !e.name.includes('.test.') && e.name !== 'i18n.ts') files.push(f); } }
walk('src');
const missing = [];
const used = new Set();
let dynamic = 0;
for (const f of files) {
  const code = fs.readFileSync(f, 'utf8');
  for (const m of code.matchAll(/\btf?\s*\(\s*(['"])([A-Za-z0-9_.-]+)\1/g)) {
    const key = m[2];
    used.add(key);
    if (!catalogs.en.has(key) || !catalogs.fa.has(key)) missing.push(`${f}: ${key}`);
  }
  for (const m of code.matchAll(/\bt(?:f)?\s*\(\s*(?!['"])/g)) dynamic++;
}
console.log('used static keys', used.size, 'missing', missing.length);
for (const m of [...new Set(missing)].slice(0, 80)) console.log('MISSING', m);
console.log('dynamic t/tf calls', dynamic);