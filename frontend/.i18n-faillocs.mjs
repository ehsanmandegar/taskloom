import fs from "node:fs";
const log = fs.readFileSync(".i18n-test.log", "utf8");
const lines = log.split(/\r?\n/);
const seen = [];
for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(/at TestContext\.<anonymous> \(file:\/\/\/.*\/src\/([^:]+):(\d+):(\d+)\)/);
  if (m) { const key = m[1] + ":" + m[2]; if (!seen.includes(key)) seen.push(key); }
}
console.log(seen.join("\n"));
