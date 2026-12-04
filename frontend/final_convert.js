import fs from 'fs';

// Read the files
const releasePath = 'src/release_management.jsx';
const sdlcPath = 'src/sdlc_dashboard.jsx';

let releaseContent = fs.readFileSync(releasePath, 'utf8');
let sdlcContent = fs.readFileSync(sdlcPath, 'utf8');

console.log('🔧 Manual Conversion - Targeting specific patterns\n');

// RELEASE MANAGEMENT - Target specific unchanged strings
const releaseReplacements = {
  // These are the exact strings we see in browser
  'نام شما \\(ثبت در تاریخچه\\)': "t('release_admin_name')",
  'فقط اگر سرور با TASKLOOM_ADMIN_TOKEN اجرا شده باشد': "t('release_admin_token_hint')",
  'ساخت نسخهٔ جدید': "t('release_create_new')",
  'مخزنی با تسک ادغام\\u200cشده در develop نیست': "t('release_no_repository')",
  'جستجوی شناسه یا عنوان تسک': "t('release_search_placeholder')",
  'جستجوی تسک': "t('release_search_aria')",
  'همهٔ گردش\\u200cکارها': "t('release_all_workflows')",
  'همهٔ وضعیت\\u200cها': "t('release_all_statuses')",
  'فقط قابل انتخاب': "t('release_eligible_only')",
  'انتخاب': "t('select')",
  'تسکی با این فیلترها پیدا نشد\\.': "t('release_table_no_tasks_filter')",
  'هنوز تسکی با تأیید نهایی در develop ادغام نشده است\\.': "t('release_table_no_tasks')",
  'بازبینی انتخاب\\u200cها': "t('release_review_button')",
  'بازبینی پیش از شروع': "t('release_review_title')",
  'شروع ساخت نسخه': "t('release_start_button')",
  'در حال شروع…': "t('release_starting')",
  'تأیید و ادغام در': "t('release_approve_merge')",
  'بازسازی از sandbox': "t('release_rebuild')",
  'آزمون\\u200cها پایان یافتند': "t('release_tests_done')",
};

// SDLC DASHBOARD - Target the stats we see
const sdlcReplacements = {
  'مدیریت چرخه کامل توسعه نرم\\u200cافزار': "t('sdlc_complete_cycle')",
  'آمار و خودکارسازی': "t('metrics_automation')",
  'تسک\\u200cها': "t('tasks')",
  'نرخ موفقیت': "t('metrics_success_rate')",
  'میانگین زمان چرخه': "t('metrics_avg_cycle')",
  'موفقیت در اولین تلاش': "t('metrics_first_pass')",
  'نرخ خودکارسازی': "t('metrics_automation_rate')",
  'تلاش مجدد خودکار': "t('metrics_auto_retries')",
};

function applyReplacements(content, replacements, fileName) {
  let count = 0;
  for (const [pattern, replacement] of Object.entries(replacements)) {
    const regex = new RegExp(pattern, 'g');
    const before = content;
    content = content.replace(regex, replacement);
    if (content !== before) {
      count++;
      console.log(`  ✓ Replaced: ${pattern.substring(0, 30)}...`);
    }
  }
  console.log(`\n  ${fileName}: ${count} patterns replaced\n`);
  return content;
}

releaseContent = applyReplacements(releaseContent, releaseReplacements, 'release_management.jsx');
sdlcContent = applyReplacements(sdlcContent, sdlcReplacements, 'sdlc_dashboard.jsx');

// Write back
fs.writeFileSync(releasePath, releaseContent, 'utf8');
fs.writeFileSync(sdlcPath, sdlcContent, 'utf8');

// Check results
const releasePersian = (releaseContent.match(/[\u0600-\u06FF]/g) || []).length;
const sdlcPersian = (sdlcContent.match(/[\u0600-\u06FF]/g) || []).length;

console.log('='.repeat(60));
console.log('✅ Targeted Conversion Complete');
console.log('='.repeat(60));
console.log(`release_management.jsx: ${releasePersian} Persian chars`);
console.log(`sdlc_dashboard.jsx: ${sdlcPersian} Persian chars`);
console.log(`TOTAL: ${releasePersian + sdlcPersian} Persian chars`);
console.log('='.repeat(60));
