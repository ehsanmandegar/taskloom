import fs from 'node:fs';
const file = 'src/i18n.ts';
let raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
let s = raw.replace(/\r\n/g, '\n');
const from = `export function initializeLanguage(): "en" | "fa" {
  const savedLanguage = localStorage.getItem("taskloom.language");
  if (savedLanguage && ["en", "fa"].includes(savedLanguage)) {
    currentLanguage = savedLanguage as "en" | "fa";
    return currentLanguage;
  }
  currentLanguage = DEFAULT_LANGUAGE;
  return currentLanguage;
}`;
const to = `export function initializeLanguage(): "en" | "fa" {
  const savedLanguage = localStorage.getItem("taskloom.language");
  if (savedLanguage && ["en", "fa"].includes(savedLanguage)) {
    currentLanguage = savedLanguage as "en" | "fa";
  } else {
    currentLanguage = DEFAULT_LANGUAGE;
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = currentLanguage;
    document.documentElement.dir = currentLanguage === "fa" ? "rtl" : "ltr";
  }
  return currentLanguage;
}`;
if (!s.includes(from)) throw new Error('anchor not found');
s = s.replace(from, to);
fs.writeFileSync(file, s.replace(/\n/g, eol), 'utf8');
console.log('updated', file, 'eol', JSON.stringify(eol));