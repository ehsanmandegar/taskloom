import fs from 'node:fs';
import path from 'node:path';
const files = [];
function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(jsx?|tsx?)$/.test(e.name) && !e.name.includes('.test.') && e.name !== 'i18n.ts') files.push(f); } }
walk('src');
for (const f of files) {
  const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    if (/\btf?\s*\(\s*(?!['"])[a-zA-Z_$]/.test(line) && !/function t\(|\.replace|test\(/.test(line)) {
      console.log(`${f}:${i + 1}: ${line.trim().slice(0, 160)}`);
    }
  });
}