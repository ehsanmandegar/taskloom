import fs from "node:fs";
const src = fs.readFileSync("src/i18n.ts", "utf8");
const enPart = src.slice(0, src.indexOf("const fa"));
const faPart = src.slice(src.indexOf("const fa"));
const parse = part => { const o = {}; for (const m of part.matchAll(/^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)) o[m[1]] = JSON.parse('"' + m[2] + '"'); return o; };
const en = parse(enPart), fa = parse(faPart);
for (const k of ["stage_name_analysis","stage_name_backend","stage_name_frontend","stage_name_n8n","stage_name_qa","ai_stage_qa","release_table_col_workflow","provider","model","error","release","description","git_tasks_col_status","table_header_last_update","create_task_priority","intervention_response","release_table_col_id"]) console.log(k, "=> EN:", en[k], "| FA:", fa[k]);
console.log("total en", Object.keys(en).length, "fa", Object.keys(fa).length);
