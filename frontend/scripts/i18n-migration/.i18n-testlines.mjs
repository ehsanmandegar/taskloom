import fs from 'node:fs';
const lines = fs.readFileSync('src/main.test.js', 'utf8').split(/\r?\n/);
const persian = /[\u0600-\u06FF]/;
lines.forEach((l, i) => { if (persian.test(l)) console.log(`${i + 1}: ${l.trim()}`); });
console.log('--- sdlc_automation.test.js ---');
fs.readFileSync('src/sdlc_automation.test.js', 'utf8').split(/\r?\n/).forEach((l, i) => { if (persian.test(l)) console.log(`${i + 1}: ${l.trim()}`); });
console.log('--- theme.test.js ---');
fs.readFileSync('src/theme.test.js', 'utf8').split(/\r?\n/).forEach((l, i) => { if (persian.test(l)) console.log(`${i + 1}: ${l.trim()}`); });