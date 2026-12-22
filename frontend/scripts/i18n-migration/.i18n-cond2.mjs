import { parse } from '@babel/parser';
import fs from 'node:fs';
import path from 'node:path';
const persian = /[\u0600-\u06FF]/;
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, {withFileTypes: true})) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx?|tsx?)$/.test(e.name) && !e.name.includes('.test.') && e.name !== 'i18n.ts') files.push(f); } }
walk('src');
let n = 0; const rows = [];
for (const file of files.sort()) {
  const src = fs.readFileSync(file, 'utf8');
  let ast; try { ast = parse(src, {sourceType: 'module', plugins: ['jsx','typescript'], errorRecovery: true}); } catch { continue; }
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'ConditionalExpression') {
      const test = src.slice(node.test.start, node.test.end);
      const c = node.consequent, a = node.alternate;
      const simple = x => x.type === 'StringLiteral' || (x.type === 'TemplateLiteral' && x.expressions.length === 0);
      if (/isRTL|language\s*===\s*['\"]fa['\"]/.test(test) && simple(c) && simple(a)) {
        n++;
        const cv = c.type === 'StringLiteral' ? c.value : c.quasis[0].value.cooked;
        const av = a.type === 'StringLiteral' ? a.value : a.quasis[0].value.cooked;
        rows.push({file, line: node.loc.start.line, test, fa: cv, en: av});
      }
    }
    for (const k of Object.keys(node)) { if (['loc','start','end','extra'].includes(k)) continue; visit(node[k]); }
  };
  visit(ast);
}
console.log('manual bilingual string conditionals:', n);
for (const r of rows) console.log(`${r.file}:${r.line} [${r.test}] fa=${JSON.stringify(r.fa.slice(0,60))} en=${JSON.stringify(r.en.slice(0,60))}`);

