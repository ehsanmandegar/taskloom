import fs from "node:fs";
let s = fs.readFileSync("src/combo_management.jsx", "utf8");
if (!s.includes("fontWeight: 600'")) throw new Error("syntax anchor missing");
s = s.replace("fontWeight: 600'", "fontWeight: 600");
fs.writeFileSync("src/combo_management.jsx", s);
console.log("fixed syntax error in combo_management.jsx");
