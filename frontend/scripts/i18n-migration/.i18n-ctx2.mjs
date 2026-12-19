import fs from 'node:fs';
function ctx(file, term, before = 140, after = 220, max = 4) {
  const code = fs.readFileSync(file, 'utf8');
  let idx = code.indexOf(term), n = 0;
  while (idx !== -1 && n < max) {
    console.log(`\n[${file} :: ${term} #${++n}] ...${code.slice(Math.max(0, idx - before), idx + after).replace(/\s+/g, ' ')}...`);
    idx = code.indexOf(term, idx + term.length);
  }
}
ctx('src/sdlc_dashboard.jsx', 'Jira issue');
ctx('src/sdlc_dashboard.jsx', 'PR #');
ctx('src/sdlc_dashboard.jsx', 'sdlc/<task-id>');
ctx('src/sdlc_dashboard.jsx', 'GitHub Repository URL');
ctx('src/sdlc_dashboard.jsx', 'Create at https://github.com/settings/tokens');
ctx('src/sdlc_dashboard.jsx', '>off<', 160, 200, 3);
ctx('src/sdlc_dashboard.jsx', '>Agent<', 160, 200, 3);
ctx('src/sdlc_dashboard.jsx', '>Commit<', 160, 220, 3);
ctx('src/sdlc_dashboard.jsx', '>repo<', 160, 160, 3);
ctx('src/team_admin.jsx', 'delivery');
ctx('src/team_admin.jsx', 'qa_reviewer');
ctx('src/workflow_stages.jsx', 'placeholder="PM"');