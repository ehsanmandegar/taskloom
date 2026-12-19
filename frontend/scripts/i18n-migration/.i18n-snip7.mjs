import fs from 'node:fs';
const code = fs.readFileSync('src/team_admin.jsx', 'utf8');
for (const term of ['ACCESS_DENIED', 'LOGIN_ROLES', 'onClick={onClose}']) {
  const idx = code.indexOf(term);
  console.log(`\n[${term}] ${idx === -1 ? 'NOT FOUND' : '...' + code.slice(Math.max(0, idx - 100), idx + 420).replace(/\s+/g, ' ') + '...'}`);
}