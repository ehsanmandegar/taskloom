import { parse } from '@babel/parser';
import fs from 'node:fs';

const src = fs.readFileSync('src/i18n.ts', 'utf8');
const ast = parse(src, { sourceType: 'module', plugins: ['typescript'] });
let fa = {};
for (const node of ast.program.body) {
  if (node.type === 'VariableDeclaration') for (const decl of node.declarations) {
    if (decl.id.name === 'fa') for (const prop of decl.init.properties) {
      const key = prop.key.type === 'StringLiteral' ? prop.key.value : prop.key.name;
      fa[key] = prop.value.value;
    }
  }
}

const testLines = fs.readFileSync('src/main.test.js', 'utf8').split(/\r?\n/);
const persian = /[\u0600-\u06FF]/;
for (let i = 0; i < testLines.length; i++) {
  const l = testLines[i];
  if (!persian.test(l)) continue;
  // extract contiguous runs containing Persian and spaces/punctuation
  const clean = l.replace(/\\([.(){}[\]|?+*^$])/g, '$1');
  const runs = clean.match(/[\u0600-\u06FF][\u0600-\u06FF\u200c\s\.\-_:،؛«»()\/…{}A-Za-z0-9$]*/g) || [];
  for (const runRaw of runs) {
    let run = runRaw.trim();
    if (!run) continue;
    // strip trailing code junk after persian segment heuristically
    const matches = Object.entries(fa).filter(([k, v]) => v && (v.includes(run) || run.includes(v))).map(([k, v]) => `${k}=${v}`);
    console.log(`L${i + 1}: [${run}] -> ${matches.slice(0, 4).join(' || ') || '(no catalog match)'}`);
  }
}