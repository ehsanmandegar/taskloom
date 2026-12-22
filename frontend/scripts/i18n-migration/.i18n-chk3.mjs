import fs from 'node:fs';
const f = JSON.parse(fs.readFileSync('.i18n-final.json', 'utf8'));
for (const k of ['team_area_system','team_area_team','workspace_label','nav_breadcrumb','combo_select_project']) {
  const hit = f.newEntries?.find(e => e.key === k);
  console.log(k, hit ? JSON.stringify(hit) : 'not in newEntries');
}
console.log('newEntries count', f.newEntries?.length);