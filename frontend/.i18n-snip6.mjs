import fs from 'node:fs';
const code = fs.readFileSync('src/main.jsx', 'utf8');
for (const term of ['pendingTodoCount']) {
  let idx = code.indexOf(term), n = 0;
  while (idx !== -1 && n++ < 6) {
    console.log(`\n[${term}#${n}] ...${code.slice(Math.max(0, idx - 120), idx + 170).replace(/\s+/g, ' ')}...`);
    idx = code.indexOf(term, idx + term.length);
  }
}