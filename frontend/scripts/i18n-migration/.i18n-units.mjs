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

const collapse = s => s.replace(/\s+/g, ' ').trim();
const templateCanonical = node => {
  let out = '';
  node.quasis.forEach((q, i) => {
    out += q.value.cooked ?? q.value.raw;
    if (i < node.expressions.length) out += `{${i}}`;
  });
  return out;
};
const simpleText = node => {
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked ?? node.quasis[0].value.raw;
  if (node.type === 'TemplateLiteral') return templateCanonical(node);
  return null;
};

const unitMap = new Map();
const addUnit = (fa, kind, file, line, hintEn = undefined) => {
  const id = 'U' + String(unitMap.size + 1).padStart(4, '0');
  unitMap.set(id, {id, kind, fa, hintEn, files: [{file, line}]});
  return id;
};
const findUnit = (kind, fa) => {
  for (const [id, u] of unitMap) if (u.kind === kind && u.fa === fa) return id;
  return null;
};
const addOrMerge = (kind, fa, file, line, hintEn) => {
  let id = findUnit(kind === 'Conditional' ? 'String' : kind, fa) || findUnit(kind, fa);
  if (kind === 'Conditional') id = findUnit('Conditional', fa);
  if (id) { unitMap.get(id).files.push({file, line}); if (hintEn && !unitMap.get(id).hintEn) unitMap.get(id).hintEn = hintEn; return id; }
  return addUnit(fa, kind, file, line, hintEn);
};

const locStrings = new Set(['rtl','ltr','fa-IR-u-nu-latn','en-US','fa-IR','en']);
const dirRows = [];

for (const file of files.sort()) {
  const src = fs.readFileSync(file, 'utf8');
  let ast;
  try { ast = parse(src, {sourceType: 'module', plugins: ['jsx','typescript'], errorRecovery: true}); }
  catch (e) { console.error('PARSE FAIL', file, e.message); continue; }
  const visited = new Set();

  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'ConditionalExpression') {
      const test = src.slice(node.test.start, node.test.end);
      const c = node.consequent, a = node.alternate;
      const cf = simpleText(c), af = simpleText(a);
      if (/isRTL|language\s*===\s*['\"]fa['\"]/.test(test) && cf !== null && af !== null && (persian.test(cf) || persian.test(af))) {
        if (locStrings.has(cf) && locStrings.has(af)) {
          dirRows.push({file, line: node.loc.start.line, fa: cf, en: af});
        } else {
          addOrMerge('Conditional', cf, file, node.loc.start.line, af);
        }
        visited.add(c); visited.add(a);
      }
    }
    for (const key of Object.keys(node)) {
      if (['loc','start','end','extra'].includes(key)) continue;
      visit(node[key]);
    }
  };
  visit(ast);

  // second pass for unconsumed string/JSXText/template units
  const visit2 = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit2); return; }
    if (!visited.has(node)) {
      if (node.type === 'StringLiteral' && persian.test(node.value)) {
        addOrMerge('String', node.value, file, node.loc.start.line);
      } else if (node.type === 'JSXText' && persian.test(node.value) && node.value.trim()) {
        addOrMerge('JSX', collapse(node.value), file, node.loc.start.line);
      } else if (node.type === 'TemplateLiteral' && persian.test(node.quasis.map(q => q.value.cooked ?? q.value.raw).join(''))) {
        addOrMerge('Template', templateCanonical(node), file, node.loc.start.line);
      }
    }
    for (const key of Object.keys(node)) {
      if (['loc','start','end','extra'].includes(key)) continue;
      visit2(node[key]);
    }
  };
  visit2(ast);
}

fs.writeFileSync('.i18n-units.json', JSON.stringify({units: [...unitMap.values()], dirRows}, null, 1));
const kinds = {};
for (const u of unitMap.values()) kinds[u.kind] = (kinds[u.kind] || 0) + 1;
console.log('UNITS', unitMap.size, kinds, 'dirRows', dirRows.length);
