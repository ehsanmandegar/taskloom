import fs from 'node:fs';
const code = fs.readFileSync('src/main.jsx', 'utf8');
for (const term of ['team_global_admin_panel','team_team_admin_panel','team_area_system','team_area_team','adminArea']) {
  const lines = code.split(/\r?\n/);
  const hits = [];
  lines.forEach((l, i) => { if (l.includes(term)) hits.push(i + 1); });
  console.log(term, 'lines:', hits.join(', '), 'count:', (code.match(new RegExp(term, 'g')) || []).length);
}