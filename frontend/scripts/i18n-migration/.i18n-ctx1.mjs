import fs from 'node:fs';
function ctx(file, term, before = 120, after = 200, max = 6) {
  const code = fs.readFileSync(file, 'utf8');
  let idx = code.indexOf(term), n = 0;
  while (idx !== -1 && n < max) {
    console.log(`\n[${file} :: ${term} #${++n}] ...${code.slice(Math.max(0, idx - before), idx + after).replace(/\s+/g, ' ')}...`);
    idx = code.indexOf(term, idx + term.length);
  }
}
ctx('src/main.jsx', 'Todo queue');
ctx('src/main.jsx', '>Explorer<');
ctx('src/main.jsx', 'Git hosting');
ctx('src/main.jsx', 'Agent delivery console');
ctx('src/main.jsx', 'AutoGenerate');
ctx('src/main.jsx', '>token<', 150, 180, 3);
ctx('src/dashboard.jsx', 'TASKLOOM');
ctx('src/release_management.jsx', 'TASKLOOM');
ctx('src/release_management.jsx', 'file(s)');
ctx('src/release_management.jsx', 'exit');
ctx('src/create_task.jsx', 'runtime');