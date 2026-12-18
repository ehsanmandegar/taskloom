import fs from "node:fs";
const all = JSON.parse(fs.readFileSync(".i18n-map.json", "utf8"));
const pick = ["T0004","T0119","T0296","T0316","T0456","T0678","T0682","T0713","T0722","T0325","T0120"];
for (const id of pick) { const x = all.find(y => y.id === id); console.log(id, x.key, JSON.stringify(x.en)); }
// also find any replacement char or mojibake
const bad = all.filter(x => /\uFFFD|â€|Ã/.test(x.en));
console.log("bad", bad.length, bad.slice(0, 5).map(x => x.id + " " + JSON.stringify(x.en)));
