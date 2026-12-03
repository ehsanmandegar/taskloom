import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Files to process
const files = [
  'src/release_management.jsx',
  'src/dashboard.jsx',
  'src/git_tasks.jsx',
  'src/ai_provider_config.jsx',
  'src/model_settings.jsx',
  'src/ui_tag.jsx',
  'src/ui.jsx',
  'src/sdlc_automation.jsx',
  'src/sdlc_dashboard.jsx',
  'src/project_builder.jsx',
];

// Persian text regex - matches Persian strings in JSX/JS
const persianStringRegex = /(['"`])([^'"`]*[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF][^'"`]*)\1/g;

// Generate a key from Persian text
function generateKey(text) {
  // Common mappings
  const mappings = {
    'خطا': 'error',
    'خطای': 'error',
    'سرور': 'server',
    'تسک': 'task',
    'تسک‌ها': 'tasks',
    'پروژه': 'project',
    'پروژه‌ها': 'projects',
    'برنچ': 'branch',
    'مخزن': 'repository',
    'نسخه': 'version',
    'بارگذاری': 'loading',
    'ذخیره': 'save',
    'ذخیره‌سازی': 'saving',
    'حذف': 'delete',
    'ویرایش': 'edit',
    'ایجاد': 'create',
    'به‌روزرسانی': 'update',
    'تأیید': 'confirm',
    'لغو': 'cancel',
    'بستن': 'close',
    'ثبت': 'submit',
    'جستجو': 'search',
    'فیلتر': 'filter',
    'مرحله': 'stage',
    'وضعیت': 'status',
    'عامل': 'agent',
    'عامل‌ها': 'agents',
    'گردش کار': 'workflow',
    'تحلیل': 'analysis',
    'توسعه': 'development',
    'آزمون': 'test',
    'تست': 'test',
    'انسان': 'human',
    'خودکار': 'auto',
    'دستی': 'manual',
    'فعال': 'active',
    'غیرفعال': 'inactive',
    'موفق': 'success',
    'ناموفق': 'failed',
    'انجام شده': 'done',
    'در حال': 'running',
    'منتظر': 'waiting',
    'تأیید نهایی': 'final_approval',
    'بازبینی': 'review',
    'ادغام': 'merge',
    'کامیت': 'commit',
  };

  // Check if we have a direct mapping
  const trimmed = text.trim();
  if (mappings[trimmed]) {
    return mappings[trimmed];
  }

  // Generate key from text
  let key = trimmed
    .replace(/[^\u0600-\u06FF\u0750-\u077F\u08A0-\u08FFa-zA-Z0-9\s]/g, '') // Remove special chars
    .split(/\s+/)
    .slice(0, 5) // Max 5 words
    .join('_');

  // Transliterate Persian to English
  const persianToEnglish = {
    'ا': 'a', 'آ': 'a', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ث': 's',
    'ج': 'j', 'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z',
    'ر': 'r', 'ز': 'z', 'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's',
    'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f',
    'ق': 'q', 'ک': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n',
    'و': 'v', 'ه': 'h', 'ی': 'y', 'ئ': 'y', 'ة': 'e', 'ي': 'i',
    '‌': '_', 'ـ': '', '؛': '', '،': '', '؟': '',
  };

  key = key.split('').map(char => persianToEnglish[char] || char).join('');
  key = key.replace(/[^a-z0-9_]/gi, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  
  return key.toLowerCase();
}

// Extract all Persian strings from a file
function extractPersianStrings(content) {
  const strings = new Map();
  let match;

  while ((match = persianStringRegex.exec(content)) !== null) {
    const text = match[2];
    if (text && text.trim().length > 0) {
      const key = generateKey(text);
      if (!strings.has(key)) {
        strings.set(key, text);
      } else {
        // Handle collision by adding suffix
        let counter = 2;
        let newKey = `${key}_${counter}`;
        while (strings.has(newKey)) {
          counter++;
          newKey = `${key}_${counter}`;
        }
        strings.set(newKey, text);
      }
    }
  }

  return strings;
}

// Main extraction process
console.log('🔍 شروع استخراج متن‌های فارسی...\n');

const allStrings = new Map();

files.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (!fs.existsSync(filePath)) {
    console.log(`⚠️  ${file} - فایل پیدا نشد`);
    return;
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const strings = extractPersianStrings(content);
  
  console.log(`📄 ${file}: ${strings.size} متن یونیک`);
  
  strings.forEach((text, key) => {
    if (!allStrings.has(key)) {
      allStrings.set(key, text);
    }
  });
});

console.log(`\n✅ مجموع ${allStrings.size} کلید منحصر به فرد استخراج شد\n`);

// Save to JSON for review
const extractedData = {
  totalKeys: allStrings.size,
  strings: Object.fromEntries(allStrings)
};

fs.writeFileSync(
  path.join(__dirname, 'extracted_persian.json'),
  JSON.stringify(extractedData, null, 2),
  'utf8'
);

console.log('💾 فایل extracted_persian.json ذخیره شد');
console.log('\n📋 نمونه کلیدها:');
let count = 0;
for (const [key, text] of allStrings) {
  console.log(`   ${key}: "${text}"`);
  count++;
  if (count >= 20) {
    console.log(`   ... و ${allStrings.size - 20} کلید دیگر`);
    break;
  }
}
