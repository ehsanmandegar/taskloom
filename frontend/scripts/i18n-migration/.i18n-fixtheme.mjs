import fs from 'node:fs';
const file = 'src/theme.test.js';
let s = fs.readFileSync(file, 'utf8');
const from = 'assert.match(main, /<DirectionProvider dir="rtl">/);';
const to = 'assert.match(main, /<DirectionProvider dir=\\{direction\\}>/);';
if (!s.includes(from)) throw new Error('anchor not found');
s = s.replace(from, to);
fs.writeFileSync(file, s, 'utf8');
console.log('updated', file);