import fs from 'node:fs';
function ctx(file, term, before = 160, after = 260, max = 3) {
  const code = fs.readFileSync(file, 'utf8');
  let idx = code.indexOf(term), n = 0;
  while (idx !== -1 && n < max) {
    console.log(`\n[${file} :: ${term} #${++n}] ...${code.slice(Math.max(0, idx - before), idx + after).replace(/\s+/g, ' ')}...`);
    idx = code.indexOf(term, idx + term.length);
  }
}
ctx('src/ui.jsx', 'dir="rtl"', 240, 260, 2);
ctx('src/main.jsx', 'dir="rtl"', 220, 260, 3);
ctx('src/sdlc_dashboard.jsx', 'dir="rtl"', 220, 240, 3);
ctx('src/main.jsx', 'EXPLORER', 200, 240, 2);
ctx('src/main.jsx', 'Chat with', 200, 220, 2);
ctx('src/main.jsx', 'Create MR', 160, 200, 2);
ctx('src/main.jsx', 'Copy failed', 160, 200, 2);
ctx('src/main.jsx', '>token<', 160, 200, 2);
ctx('src/sdlc_dashboard.jsx', 'Human answered', 200, 220, 2);
ctx('src/sdlc_dashboard.jsx', 'Another Taskloom server', 200, 240, 3);
ctx('src/project_creation_progress.jsx', 'Failed to poll progress', 100, 180, 2);
ctx('src/workflow_stages.jsx', 'Invalid stage catalog', 200, 200, 2);