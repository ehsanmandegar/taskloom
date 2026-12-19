import fs from "node:fs";
let s = fs.readFileSync(".i18n-final.mjs", "utf8");
s = s.replace(
  'if (overrideByKey[mk]) { key = overrideByKey[mk].key; extraOverrides.set(key, { key, en: overrideByKey[mk].en, fa: u.fa }); }\n    else key = mk;',
  'if (overrideByKey[mk] && faCatalog[mk] !== u.fa) { key = overrideByKey[mk].key; extraOverrides.set(key, { key, en: overrideByKey[mk].en, fa: u.fa }); }\n    else key = mk;'
);
fs.writeFileSync(".i18n-final.mjs", s);
