import { parse } from '@babel/parser';
import fs from 'node:fs';
import path from 'node:path';
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx?|tsx?)$/.test(e.name)) files.push(f); } }
walk('src');
let bad = 0;
for (const f of files.sort()) {
  try {
    parse(fs.readFileSync(f, 'utf8'), { sourceType: 'module', plugins: ['jsx', 'typescript'] });
  } catch (e) { bad++; console.log('PARSE FAIL', f, e.message); }
}
console.log('parsed', files.length, 'files, failures:', bad);
// verify relative imports without extension resolve to an existing file (or .js/.ts/.jsx/.tsx)
let unresolved = 0;
for (const f of files) {
  const code = fs.readFileSync(f, 'utf8');
  for (const m of code.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const spec = m[1];
    const base = path.resolve(path.dirname(f), spec);
    const candidates = [base, base + '.js', base + '.jsx', base + '.ts', base + '.tsx', path.join(base, 'index.js'), path.join(base, 'index.jsx'), path.join(base, 'index.ts'), path.join(base, 'index.tsx')];
    if (!candidates.some(c => fs.existsSync(c))) { unresolved++; console.log('UNRESOLVED', f, spec); }
  }
}
console.log('unresolved relative imports:', unresolved);