import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Comprehensive list of Persian to key mappings - expanded
const persianToKey = [
  // Stats and counts
  ['کل تسک‌ها', 'dashboard_stats_total'],
  ['در حال اجرا', 'running'],
  ['نیازمند تأیید', 'needs_approval'],
  ['انجام شده', 'done'],
  ['تأییدشده', 'done'],
  ['ناموفق', 'failed'],
  ['بازبینی‌ها', 'revisions'],
  ['مراحل نقش‌ها', 'dashboard_stats_stages'],
  
  // Release management specific
  ['مدیریت نسخه', 'release_management_title'],
  ['وضعیت Git تسک', 'release_git_panel_title'],
  ['شناسهٔ تسک', 'release_task_id'],
  ['برنچ تسک', 'release_task_branch'],
  ['برنچ مبنا', 'release_base_branch'],
  ['آخرین commit', 'release_last_commit'],
  ['ادغام در develop', 'release_merge_develop'],
  ['نسخه‌های انتشار', 'release_versions'],
  ['هویت مدیر', 'release_admin_identity'],
  ['نام شما', 'release_admin_name'],
  ['توکن مدیر', 'release_admin_token'],
  ['ساخت نسخه', 'release_create_new'],
  ['شمارهٔ نسخه', 'release_version_label'],
  ['تاریخچهٔ نسخه‌ها', 'release_history_title'],
  ['سازنده', 'release_history_col_creator'],
  ['ایجاد', 'release_history_col_created'],
  
  // SDLC Dashboard specific  
  ['پلتفرم SDLC', 'sdlc_platform'],
  ['ایجاد تسک جدید', 'create_new_task'],
  ['خط تولید SDLC', 'sdlc_pipeline'],
  ['همه تسک‌ها', 'all_tasks'],
  ['درخواست‌های انسانی', 'human_requests'],
  
  // Common table headers
  ['عنوان تسک', 'task_title_field'],
  ['شرح تسک', 'task_description_field'],
  ['گردش کار', 'workflow'],
  ['تغییرات منتشرنشده', 'release_table_col_pending'],
  
  // Form labels
  ['عنوان', 'title'],
  ['شناسه', 'table_header_id'],
  ['وضعیت', 'status'],
  ['مخزن', 'repository'],
  ['برنچ', 'branch'],
  
  // Common words
  ['تسک‌ها', 'tasks'],
  ['تسک', 'task'],
  ['پروژه‌ها', 'projects'],
  ['پروژه', 'project'],
  ['نسخه‌ها', 'releases'],
  ['نسخه', 'version'],
  ['مرحله', 'stage'],
  ['اولویت', 'priority'],
  
  // Actions - longer phrases first
  ['به‌روزرسانی', 'update'],
  ['در حال دریافت…', 'release_refreshing'],
  ['در حال ذخیره…', 'saving'],
  ['در حال بارگذاری...', 'loading'],
  ['تأیید', 'approve'],
  ['انصراف', 'cancel'],
  ['حذف', 'delete'],
  ['ویرایش', 'edit'],
  ['ذخیره', 'save'],
  ['بستن', 'close'],
  ['بازگشت', 'back'],
  ['شروع', 'start'],
  ['تلاش مجدد', 'retry'],
  
  // States
  ['خطا', 'error'],
  ['موفقیت', 'success'],
  
  // Yes/No
  ['بله', 'yes'],
  ['خیر', 'no'],
];

function bulkConvert(filePath) {
  console.log(`\n🔄 Converting ${path.basename(filePath)}...`);
  
  let content = fs.readFileSync(filePath, 'utf8');
  const originalPersian = (content.match(/[\u0600-\u06FF]/g) || []).length;
  
  // Add import if missing
  if (!content.includes("import { t } from './i18n'") && !content.includes('from "./i18n"')) {
    const lines = content.split('\n');
    let importAdded = false;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith('import ') && lines[i].includes('from')) {
        // Add after last import
        if (i < lines.length - 1 && !lines[i + 1].startsWith('import')) {
          lines.splice(i + 1, 0, "import { t } from './i18n';");
          importAdded = true;
          break;
        }
      }
    }
    if (importAdded) {
      content = lines.join('\n');
      console.log('  ✓ Added import');
    }
  }
  
  let replacements = 0;
  
  // Replace each Persian phrase
  for (const [persian, key] of persianToKey) {
    // Pattern 1: >{persian}<
    const pattern1 = new RegExp(`>\\s*${persian}\\s*<`, 'g');
    if (pattern1.test(content)) {
      content = content.replace(pattern1, `>{t('${key}')}<`);
      replacements++;
    }
    
    // Pattern 2: '{persian}' or "{persian}"
    const pattern2 = new RegExp(`['"]${persian}['"]`, 'g');
    if (pattern2.test(content)) {
      content = content.replace(pattern2, `{t('${key}')}`);
      replacements++;
    }
    
    // Pattern 3: Skip template strings - too complex
    // Will handle manually if needed
  }
  
  // Write back
  fs.writeFileSync(filePath, content, 'utf8');
  
  const finalPersian = (content.match(/[\u0600-\u06FF]/g) || []).length;
  const reduction = originalPersian - finalPersian;
  
  console.log(`  ✓ Replaced ${replacements} patterns`);
  console.log(`  ✓ Persian chars: ${originalPersian} → ${finalPersian} (${reduction} removed)`);
  console.log(`  ${finalPersian === 0 ? '✅' : '⚠️'} ${finalPersian > 0 ? `${finalPersian} remaining` : 'COMPLETE!'}`);
  
  return finalPersian;
}

// Convert both files
console.log('🚀 Bulk Conversion Starting...\n');

const releaseRemaining = bulkConvert(path.join(__dirname, 'src', 'release_management.jsx'));
const sdlcRemaining = bulkConvert(path.join(__dirname, 'src', 'sdlc_dashboard.jsx'));

console.log('\n' + '='.repeat(60));
console.log('✅ BULK CONVERSION COMPLETE!');
console.log('='.repeat(60));
console.log(`release_management.jsx: ${releaseRemaining} Persian chars remaining`);
console.log(`sdlc_dashboard.jsx: ${sdlcRemaining} Persian chars remaining`);
console.log(`TOTAL: ${releaseRemaining + sdlcRemaining} Persian chars remaining`);
console.log('='.repeat(60));
