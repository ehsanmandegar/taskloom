import fs from 'node:fs';
for (const file of ['src/main.jsx', 'src/team_admin.jsx', 'src/sdlc_dashboard.jsx', 'src/auth.js']) {
  const code = fs.readFileSync(file, 'utf8');
  const keys = [...new Set([...code.matchAll(/\btf?\s*\(\s*['"]([A-Za-z0-9_.-]+)['"]/g)].map(m => m[1]))].sort();
  console.log(`\n=== ${file} (${keys.length}) ===`);
  console.log(keys.join(' '));
}