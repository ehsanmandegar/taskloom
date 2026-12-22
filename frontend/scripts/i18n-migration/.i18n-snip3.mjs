import fs from 'node:fs';
const code = fs.readFileSync('src/main.jsx', 'utf8');
for (const term of ['admin-menu-section', 'team_global_admin_panel', 'team_team_admin_panel', 'team_project_stage_scope', 'sdlcMenu=[', 'nextMap']) {
  let idx = code.indexOf(term);
  let capital = 0;
  while (idx !== -1 && capital++ < 3) {
    console.log(`\n[${term}] ...${code.slice(Math.max(0, idx - 110), idx + 170).replace(/\s+/g, ' ')}...`);
    idx = code.indexOf(term, idx + term.length);
  }
}