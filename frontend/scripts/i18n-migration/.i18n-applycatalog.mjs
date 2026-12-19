import fs from "node:fs";

const final = JSON.parse(fs.readFileSync(".i18n-final.json", "utf8"));
const extraMissing = [
  { key: "show_advanced_options", en: "Show advanced settings", fa: "نمایش تنظیمات پیشرفته" },
  { key: "status", en: "Status", fa: "وضعیت" },
  { key: "back", en: "Back", fa: "بازگشت" },
  { key: "version", en: "Version", fa: "نسخه" },
  { key: "stage", en: "Stage", fa: "مرحله" },
  { key: "yes", en: "Yes", fa: "بله" },
  { key: "no", en: "No", fa: "خیر" },
];
const entries = [...final.newEntries, ...extraMissing];

let src = fs.readFileSync("src/i18n.ts", "utf8");
const EOL = "\r\n";

const enStart = src.indexOf("const en: Record<string, string> = {");
const faStart = src.indexOf("const fa: Record<string, string> = {");
if (enStart < 0 || faStart < 0) throw new Error("catalog blocks not found");
const enClose = src.indexOf(EOL + "};", enStart);
const faClose = src.indexOf(EOL + "};", faStart);
if (enClose < 0 || faClose < 0) throw new Error("catalog close not found");

const buildBlock = (field) => {
  const lines = [EOL + "  // Module labels and messages (project-wide bilingual sweep)"];
  for (const e of entries) lines.push("  " + JSON.stringify(e.key) + ": " + JSON.stringify(e[field]) + ",");
  return lines.join(EOL);
};
const enBlock = buildBlock("en");
const faBlock = buildBlock("fa");
src = src.slice(0, faClose).replace(/\s+$/, "") + EOL + faBlock + src.slice(faClose);
src = src.slice(0, enClose).replace(/\s+$/, "") + EOL + enBlock + src.slice(enClose);

const tAnchor = [
  'export function t(key: string, lang: "en" | "fa" = currentLanguage): string {',
  '  const translations = lang === "fa" ? fa : en;',
  '  return translations[key] || key;',
  '}',
].join(EOL);
if (!src.includes(tAnchor)) throw new Error("t() anchor not found");
const tfCode = [
  "",
  "// Translate a template key whose text uses positional placeholders ({0}, {1}, ...)",
  "export function tf(key: string, ...values: (string | number)[]): string {",
  "  return t(key).replace(/\\{(\\d+)\\}/g, (match, index) => {",
  "    const value = values[Number(index)];",
  "    return value === undefined ? match : String(value);",
  "  });",
  "}",
].join(EOL);
src = src.replace(tAnchor, tAnchor + EOL + tfCode);

fs.writeFileSync("src/i18n.ts", src);
console.log("inserted", entries.length, "entries into both blocks");