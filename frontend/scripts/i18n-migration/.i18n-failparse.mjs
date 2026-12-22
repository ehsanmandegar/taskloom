import fs from 'node:fs';
const log = fs.readFileSync('.i18n-test2.log', 'utf8').split(/\r?\n/);
let curTest = null;
for (let i = 0; i < log.length; i++) {
  const line = log[i];
  const tm = line.match(/^test at (.+)$/);
  if (tm) curTest = tm[1];
  if (/AssertionError|ReferenceError|TypeError|SyntaxError|Error:/.test(line)) {
    console.log('---', curTest);
    console.log(line.trim().slice(0, 240));
  }
}