import fs from 'node:fs';
const raw = JSON.parse(fs.readFileSync('.i18n-units.json', 'utf8'));
const list = raw.units;
for (const u of list) {
  const f = u.files?.[0];
  if (f && f.file.endsWith('main.jsx') && f.line >= 275 && f.line <= 315) console.log(u.id, u.kind, f.line, JSON.stringify(u.fa).slice(0, 100));
}
const finals = JSON.parse(fs.readFileSync('.i18n-final.json', 'utf8'));
console.log('keys:', list.filter(u => u.files?.[0]?.file.endsWith('main.jsx') && u.files[0].line >= 275 && u.files[0].line <= 315).map(u => `${u.id}=${finals.unitKey?.[u.id]}`).join(' | '));