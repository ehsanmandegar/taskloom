import fs from 'node:fs';
const raw = JSON.parse(fs.readFileSync('.i18n-units.json', 'utf8'));
for (const u of raw.units) {
  const s = JSON.stringify(u);
  if (s.includes('\u0645\u062f\u06cc\u0631\u06cc\u062a \u0633\u0627\u0645\u0627\u0646\u0647') || s.includes('\u0645\u062f\u06cc\u0631\u06cc\u062a \u062a\u06cc\u0645') || s.includes('\u0641\u0636\u0627\u06cc \u06a9\u0627\u0631\u06cc') || s.includes('nav_breadcrumb')) {
    console.log(u.id, u.kind, u.fa, u.files?.[0]?.file, u.files?.[0]?.line);
  }
}
const ts = fs.readFileSync('src/i18n.ts', 'utf8');
for (const k of ['team_area_system','team_area_team','workspace_label','nav_breadcrumb']) {
  const idx = ts.indexOf(`"${k}"`);
  console.log('\n', k, '=>', ts.slice(Math.max(0, idx - 80), idx + 120).replace(/\n/g, ' | ').slice(0, 260));
}