import fs from 'node:fs';
const code = fs.readFileSync('src/main.jsx', 'utf8');
const lines = code.split(/\r?\n/);
console.log(lines[286].slice(0, 600));
console.log('---');
console.log(lines[287].slice(0, 600));