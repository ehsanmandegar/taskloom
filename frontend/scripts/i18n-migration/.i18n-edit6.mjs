import fs from "node:fs";
const file = "src/main.test.js";
let src = fs.readFileSync(file, "utf8");
const pairs = [
  ["assert.match(source, /Generate commit message with \\$\\{taskAgentLabel\\}/);", "assert.match(source, /tf\\('main_generate_commit_message_with', taskAgentLabel\\)/);"],
  ["assert.match(source, /<Sparkles size=\\{14\\}\\/>AutoGenerate/);", "assert.match(source, /<Sparkles size=\\{14\\}\\/>\\{t\\('main_auto_generate'\\)\\}/);"],
  ["assert.match(source, /<GitCommit size=\\{16\\}\\/>commit/);", "assert.match(source, /<GitCommit size=\\{16\\}\\/>\\{t\\('main_commit'\\)\\}/);"],
  ["assert.match(source, /<Upload size=\\{16\\}\\/>push/);", "assert.match(source, /<Upload size=\\{16\\}\\/>\\{t\\('main_push'\\)\\}/);"],
];
for (const [old, next] of pairs) {
  const count = src.split(old).length - 1;
  if (count !== 1) throw new Error("count " + count + " for " + old);
  src = src.replace(old, next);
}
fs.writeFileSync(file, src, "utf8");
console.log("main.test.js ok");