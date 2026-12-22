import fs from 'node:fs';
const code = fs.readFileSync('src/main.jsx', 'utf8');
for (const term of ['const adminArea', 'const workspaceArea']) {
  let idx = code.indexOf(term);
  console.log(`\n[${term}] ${idx === -1 ? 'NOT FOUND' : '...' + code.slice(idx, idx + 260).replace(/\s+/g, ' ') + '...'}`);
}
// find the line of the sidebar and surrounding definitions
const idx = code.indexOf('const sdlcMenu=');
console.log('\n[sdlcMenu+] ...' + code.slice(idx, idx + 700).replace(/\s+/g, ' ') + '...');