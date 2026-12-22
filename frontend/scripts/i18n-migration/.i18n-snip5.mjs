import fs from 'node:fs';
const code = fs.readFileSync('src/main.jsx', 'utf8');
const idx = code.indexOf('main_active_branch_label');
console.log(code.slice(idx - 300, idx + 1300).replace(/\s+/g, ' '));