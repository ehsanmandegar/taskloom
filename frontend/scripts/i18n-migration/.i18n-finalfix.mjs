import fs from 'node:fs';

function edit(file, fn) {
  const raw = fs.readFileSync(file, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const src = raw.replace(/\r\n/g, '\n');
  const next = fn(src);
  if (next === src) { console.log('NOCHANGE', file); return; }
  fs.writeFileSync(file, next.replace(/\n/g, eol), 'utf8');
  console.log('UPDATED', file);
}

// 1) i18n.ts: add combo_select_project key to both catalogs
edit('src/i18n.ts', src => {
  if (src.includes('"combo_select_project"')) return src;
  const enMarker = '  "no": "No",\n};';
  const faMarker = '  "no": "\u062e\u06cc\u0631",\n};';
  if (!src.includes(enMarker)) throw new Error('en marker not found');
  if (!src.includes(faMarker)) throw new Error('fa marker not found');
  src = src.replace(enMarker, '  "no": "No",\n  "combo_select_project": "Select a project...",\n};');
  src = src.replace(faMarker, '  "no": "\u062e\u06cc\u0631",\n  "combo_select_project": "\u0627\u0646\u062a\u062e\u0627\u0628 \u067e\u0631\u0648\u0698\u0647...",\n};');
  return src;
});

// 2) combo_management.jsx: import t and localize the placeholder option
edit('src/combo_management.jsx', src => {
  if (!src.includes("from './i18n'")) {
    src = src.replace("import ComboSelector from './combo_selector.jsx';", "import ComboSelector from './combo_selector.jsx';\nimport { t } from './i18n';");
  }
  src = src.replace(/<option value="">[^<]*<\/option>/, '<option value="">{t(\'combo_select_project\')}</option>');
  return src;
});

// 3) project_creation_review.jsx: use tf for the per-stage warning
edit('src/project_creation_review.jsx', src => {
  if (!/import \{[^}]*\btf\b[^}]*\} from '\.\/i18n'/.test(src)) {
    src = src.replace("import { t } from './i18n';", "import { t, tf } from './i18n';");
  }
  const re = /warnings\.push\(\s*isRTL\s*\?\s*`[^`]*`\s*:\s*`[^`]*`\s*\);/;
  if (!re.test(src)) throw new Error('review warning pattern not found');
  return src.replace(re, "warnings.push(tf('project_creation_stage_no_technology', getStageLabel(stage)));");
});

// 4) project_builder.jsx: derive language from the translation context
edit('src/project_builder.jsx', src => {
  if (!src.includes("from './translation_context'")) {
    src = src.replace("import { t } from './i18n';", "import { t } from './i18n';\nimport { useTranslation } from './translation_context';");
  }
  const re = /const \[language, setLanguage\] = useState\('en'\);/;
  if (!re.test(src)) throw new Error('language state not found');
  return src.replace(re, "const { language } = useTranslation();");
});