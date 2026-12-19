import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Files to analyze (excluding i18n.ts and test files)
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

// Persian Unicode range: [\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]
const persianRegex = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+/g;

console.log('فایل‌های دارای متن فارسی:\n');
console.log('='.repeat(80));

files.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (!fs.existsSync(filePath)) {
    console.log(`⚠️  ${file} - فایل پیدا نشد`);
    return;
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const matches = content.match(persianRegex);
  
  if (matches) {
    const uniqueTexts = [...new Set(matches)];
    console.log(`\n📄 ${file}`);
    console.log(`   تعداد کل: ${matches.length}`);
    console.log(`   متن‌های یونیک: ${uniqueTexts.length}`);
    console.log(`   نمونه متن‌ها:`);
    uniqueTexts.slice(0, 10).forEach(text => {
      if (text.length > 60) {
        console.log(`     • ${text.substring(0, 60)}...`);
      } else {
        console.log(`     • ${text}`);
      }
    });
    if (uniqueTexts.length > 10) {
      console.log(`     ... و ${uniqueTexts.length - 10} متن دیگر`);
    }
  } else {
    console.log(`\n✅ ${file} - هیچ متن فارسی‌ای ندارد`);
  }
});

console.log('\n' + '='.repeat(80));
