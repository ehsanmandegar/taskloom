import { parse } from '@babel/parser';
import fs from 'node:fs';
const src = fs.readFileSync('src/i18n.ts', 'utf8');
const ast = parse(src, { sourceType: 'module', plugins: ['typescript'] });
const cat = {};
for (const node of ast.program.body) if (node.type === 'VariableDeclaration') for (const decl of node.declarations) {
  if (decl.id.name === 'en' || decl.id.name === 'fa') { cat[decl.id.name] = {}; for (const p of decl.init.properties) cat[decl.id.name][p.key.value ?? p.key.name] = p.value.value; }
}
const queries = [
  'Refresh', 'Total', 'Available', 'Needs Config', 'Loading', 'No combos', 'Missing', 'Apply to Project',
  'Select a project', 'Runtime + Model', 'Quick Model', 'Choose who', 'How would you like', 'AI-Assisted',
  'Have a conversation', 'Quick Create', 'Fill a simple', 'Tell me about', 'Describe your project',
  'Start Conversation', 'Starting', 'Close', 'Back', 'AI Runtime', 'Git hosting', 'Agent delivery',
  'Explorer', 'Git changes', 'Todo queue', 'Jira issue', 'GitHub Repository URL', 'settings/tokens',
  'TASKLOOM', 'file(s)', 'Current Project', 'Applied combo', 'Failed to load combos', 'Failed to apply',
  'Profile', 'Provider', 'Local', 'Select a project to apply', 'Execution Combo'
];
for (const q of queries) {
  const hits = Object.entries(cat.en).filter(([k, v]) => typeof v === 'string' && v.toLowerCase().includes(q.toLowerCase())).slice(0, 5);
  console.log(`## ${q}: ${hits.map(([k, v]) => `${k}="${v}"`).join(' ;; ') || '-'}`);
}