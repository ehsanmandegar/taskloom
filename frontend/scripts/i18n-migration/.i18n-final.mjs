import fs from "node:fs";

const un = JSON.parse(fs.readFileSync(".i18n-untranslated.json", "utf8"));
const units = JSON.parse(fs.readFileSync(".i18n-units.json", "utf8")).units;
const map = JSON.parse(fs.readFileSync(".i18n-map.json", "utf8"));
const src = fs.readFileSync("src/i18n.ts", "utf8");
const parseBlock = part => { const o = {}; for (const m of part.matchAll(/^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)) o[m[1]] = JSON.parse('"' + m[2] + '"'); return o; };
const existingKeys = new Set(fs.readFileSync(".i18n-keys.txt", "utf8").split(/\r?\n/).filter(Boolean));
const faCatalog = parseBlock(src.slice(src.indexOf("const fa")));

const rename = { T0324: "release_review_heading", T0332: "release_cancel_release_confirm" };
for (const row of map) if (rename[row.id]) row.key = rename[row.id];

const overrideByKey = {
  provider: { key: "provider_colon", en: "Provider:" },
  model: { key: "model_colon", en: "Model:" },
  error: { key: "error_colon", en: "Error:" },
  release_table_col_id: { key: "id_colon", en: "ID:" },
  description: { key: "description_colon", en: "Description:" },
  agent_suggest_separator: { key: "separator_comma", en: ", " },
  git_tasks_col_status: { key: "status_colon", en: "Status:" },
  release: { key: "version_colon", en: "Version:" },
  table_header_last_update: { key: "last_update_colon", en: "Last update:" },
  create_task_priority: { key: "priority_colon", en: "Priority:" },
  intervention_response: { key: "reply_colon", en: "Reply:" },
};
const overrideByFileLine = {
  "sdlc_automation.js:19": { key: "sdlc_event_created", en: "Created" },
  "sdlc_automation.js:26": { key: "sdlc_event_auto_retry", en: "Auto retry" },
  "sdlc_automation.js:27": { key: "sdlc_event_escalated", en: "Escalated to human" },
  "sdlc_automation.js:32": { key: "sdlc_event_merged", en: "Merged into develop" },
};

const matchedByFa = {};
for (const m of un.matched) {
  if (matchedByFa[m.fa] && matchedByFa[m.fa] !== m.key) throw new Error("dup matched fa " + m.fa);
  matchedByFa[m.fa] = m.key;
}

const faById = Object.fromEntries(un.new.map(x => [x.id, x.fa]));
const mapByFa = {};
const seenKey = new Set(existingKeys);
const newEntries = [];
for (const row of map) {
  const fa = faById[row.id];
  if (fa == null) throw new Error("no fa " + row.id);
  if (row.en == null) throw new Error("no en " + row.id);
  if (mapByFa[fa]) throw new Error("dup fa in map " + row.id);
  if (seenKey.has(row.key)) throw new Error("key collision " + row.key);
  seenKey.add(row.key);
  mapByFa[fa] = row.key;
  newEntries.push({ key: row.key, en: row.en, fa });
}

const unitKey = {};
const extraOverrides = new Map();
let noKey = 0;
for (const u of units) {
  let key = mapByFa[u.fa];
  if (!key) {
    for (const f of u.files) {
      const tag = f.file.replace(/\\/g, "/").split("/").pop() + ":" + f.line;
      if (overrideByFileLine[tag]) { key = overrideByFileLine[tag].key; extraOverrides.set(key, { key, en: overrideByFileLine[tag].en, fa: u.fa }); }
    }
  }
  if (!key && matchedByFa[u.fa]) {
    const mk = matchedByFa[u.fa];
    if (overrideByKey[mk] && faCatalog[mk] !== u.fa) { key = overrideByKey[mk].key; extraOverrides.set(key, { key, en: overrideByKey[mk].en, fa: u.fa }); }
    else key = mk;
  }
  if (!key) { noKey++; console.log("NO KEY", u.id, u.kind, JSON.stringify(u.fa), u.files.slice(0, 2).map(f => f.file + ":" + f.line).join(",")); }
  else unitKey[u.id] = key;
}
for (const e of extraOverrides.values()) {
  if (newEntries.some(x => x.key === e.key)) continue;
  if (seenKey.has(e.key)) throw new Error("collision " + e.key);
  seenKey.add(e.key);
  newEntries.push(e);
}
console.log("newEntries", newEntries.length, "unitKeys", Object.keys(unitKey).length, "/", units.length, "noKey", noKey);
fs.writeFileSync(".i18n-final.json", JSON.stringify({ newEntries, unitKey }, null, 1));
