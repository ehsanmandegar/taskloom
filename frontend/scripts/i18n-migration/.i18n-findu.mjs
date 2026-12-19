import fs from 'node:fs';
const units = JSON.parse(fs.readFileSync('.i18n-units.json', 'utf8'));
const finals = JSON.parse(fs.readFileSync('.i18n-final.json', 'utf8'));
const arr = Array.isArray(units) ? units : Object.values(units);
for (const u of arr) {
  const txt = u.raw || u.text || JSON.stringify(u);
  if (txt.includes('\u067e\u0646\u0644 \u0627\u062f\u0645\u06cc\u0646 \u06a9\u0644') || txt.includes('\u067e\u0646\u0644 \u0627\u062f\u0645\u06cc\u0646 \u062a\u06cc\u0645')) {
    console.log(JSON.stringify(u).slice(0, 400), '=>', finals.unitKey?.[u.id]);
  }
}