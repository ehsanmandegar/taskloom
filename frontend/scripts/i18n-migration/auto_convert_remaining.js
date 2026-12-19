import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Common replacements for both files
const commonReplacements = [
  // Import statement
  { from: /^(import .*?;)$/m, to: `$1\nimport { t } from './i18n';` },
  
  // Common Persian words
  ['شناسه', 'table_header_id'],
  ['عنوان', 'table_header_title'],
  ['پروژه', 'table_header_project'],
  ['مرحله', 'table_header_stage'],
  ['اولویت', 'table_header_priority'],
  ['آخرین بروزرسانی', 'table_header_last_update'],
  ['بازبینی', 'table_header_review'],
  ['عملیات', 'table_header_actions'],
  
  // Common status/actions
  ['در حال بارگذاری', 'loading'],
  ['خطا', 'error'],
  ['بله', 'yes'],
  ['خیر', 'no'],
  ['تأیید', 'approve'],
  ['لغو', 'cancel'],
  ['حذف', 'delete'],
  ['ویرایش', 'edit'],
  ['ذخیره', 'save'],
  ['بستن', 'close'],
];

function convertFile(filePath, specificReplacements = []) {
  console.log(`\n🔄 Converting ${path.basename(filePath)}...`);
  
  let content = fs.readFileSync(filePath, 'utf8');
  const originalLength = content.length;
  
  // Add import if not exists
  if (!content.includes("import { t } from './i18n'")) {
    const importMatch = content.match(/^(import .*?from .*?;)$/m);
    if (importMatch) {
      content = content.replace(importMatch[0], `${importMatch[0]}\nimport { t } from './i18n';`);
      console.log('  ✓ Added import statement');
    }
  }
  
  // Apply all replacements
  let replacementCount = 0;
  const allReplacements = [...commonReplacements, ...specificReplacements];
  
  for (const [persian, key] of allReplacements) {
    if (typeof persian === 'string') {
      // Simple string replacement in JSX
      const patterns = [
        // In JSX text
        new RegExp(`>\\s*${persian}\\s*<`, 'g'),
        // In strings
        new RegExp(`['"]${persian}['"]`, 'g'),
      ];
      
      for (const pattern of patterns) {
        const matches = content.match(pattern);
        if (matches) {
          content = content.replace(pattern, (match) => {
            replacementCount++;
            if (match.startsWith('>')) {
              return `>{t('${key}')}<`;
            } else {
              return `{t('${key}')}`;
            }
          });
        }
      }
    }
  }
  
  // Write back
  fs.writeFileSync(filePath, content, 'utf8');
  
  console.log(`  ✓ Made ${replacementCount} replacements`);
  console.log(`  ✓ File size: ${originalLength} → ${content.length} bytes`);
  
  // Check remaining Persian
  const persianCount = (content.match(/[\u0600-\u06FF]/g) || []).length;
  console.log(`  ${persianCount === 0 ? '✅' : '⚠️'} Remaining Persian chars: ${persianCount}`);
  
  return persianCount;
}

// Convert release_management.jsx
console.log('\n📦 Converting release_management.jsx...');
const releaseReplacements = [
  ['مدیریت نسخه', 'release_management_title'],
  ['تسک‌ها', 'tasks'],
  ['نسخه', 'version'],
  ['وضعیت', 'status'],
  ['مخزن', 'repository'],
];

const releaseRemaining = convertFile(
  path.join(__dirname, 'src', 'release_management.jsx'),
  releaseReplacements
);

// Convert sdlc_dashboard.jsx
console.log('\n📊 Converting sdlc_dashboard.jsx...');
const sdlcReplacements = [
  ['پلتفرم SDLC', 'sdlc_platform'],
  ['ایجاد تسک جدید', 'create_new_task'],
];

const sdlcRemaining = convertFile(
  path.join(__dirname, 'src', 'sdlc_dashboard.jsx'),
  sdlcReplacements
);

console.log('\n' + '='.repeat(50));
console.log('✅ Conversion Complete!');
console.log(`Release Management: ${releaseRemaining} Persian chars remaining`);
console.log(`SDLC Dashboard: ${sdlcRemaining} Persian chars remaining`);
console.log('='.repeat(50));
