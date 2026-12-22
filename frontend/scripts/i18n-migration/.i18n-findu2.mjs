import fs from 'node:fs';
const raw = JSON.parse(fs.readFileSync('.i18n-units.json', 'utf8'));
console.log('type', Array.isArray(raw) ? 'array' : Object.keys(raw).slice(0, 5));
const list = Array.isArray(raw) ? raw : (raw.units || Object.values(raw).flat());
if (!Array.isArray(list)) { console.log('not array'); process.exit(0); }
const target = '\u067e\u0646\u0644 \u0627\u062f\u0645\u06cc\u0646';
for (const u of list) {
  const s = JSON.stringify(u);
  if (s.includes(target)) console.log(u.id, u.kind, u.fa || '', u.files?.[0]?.file, u.files?.[0]?.line);
}
const finals = JSON.parse(fs.readFileSync('.i18n-final.json', 'utf8'));
const uk = finals.unitKey || {};
const ids = list.filter(u => JSON.stringify(u).includes(target)).map(u => u.id);
for (const id of ids) console.log('KEY for', id, '=>', uk[id]);