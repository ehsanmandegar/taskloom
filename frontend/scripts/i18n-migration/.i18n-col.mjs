import fs from "node:fs";
const all = JSON.parse(fs.readFileSync(".i18n-map.json", "utf8"));
const keys = new Set(fs.readFileSync(".i18n-keys.txt", "utf8").split(/\r?\n/).filter(Boolean));
const col = all.filter(x => keys.has(x.key));
console.log("collisions", col.length);
for (const x of col) console.log(x.id, x.key, "| en:", x.en);
