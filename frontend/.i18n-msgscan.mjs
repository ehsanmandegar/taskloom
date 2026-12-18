import { parse } from '@babel/parser';
import fs from 'node:fs';
import path from 'node:path';
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx?|tsx?)$/.test(e.name) && !e.name.includes('.test.') && e.name !== 'i18n.ts') files.push(f); } }
walk('src');
const msgFns = new Set(['Error', 'setError', 'setSuccess', 'alert', 'setNotice', 'confirm', 'console']);
for (const file of files.sort()) {
  const src = fs.readFileSync(file, 'utf8');
  let ast; try { ast = parse(src, { sourceType: 'module', plugins: ['jsx', 'typescript'] }); } catch { continue; }
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'StringLiteral' && /[A-Za-z]{3,}[^A-Za-z]/.test(node.value) && node.value.length > 8 && /^[A-Z][a-z]+[ .,!]/.test(node.value)) {
      // looks like a sentence, check not a tailwind/URL/selector
      if (!/^(https?:|\/|\.|[a-z-]+\s*:)/.test(node.value)) console.log(`${file}:${node.loc.start.line}: ${JSON.stringify(node.value).slice(0, 110)}`);
    }
    if (node.type === 'TemplateLiteral' && node.quasis.length) {
      const text = node.quasis.map(q => q.value.cooked || q.value.raw).join('|');
      if (/^[A-Z][a-z]+[ .,!]/.test(text) && /[A-Za-z]{3,}[^A-Za-z]/.test(text)) console.log(`${file}:${node.loc.start.line}: TPL ${JSON.stringify(text).slice(0, 110)}`);
    }
    for (const key of Object.keys(node)) { if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra') continue; visit(node[key]); }
  };
  visit(ast);
}