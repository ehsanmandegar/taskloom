import { parse } from '@babel/parser';
import fs from 'node:fs';
const src = fs.readFileSync('src/i18n.ts', 'utf8');
const ast = parse(src, { sourceType: 'module', plugins: ['typescript'] });
const cat = {};
for (const node of ast.program.body) if (node.type === 'VariableDeclaration') for (const decl of node.declarations) {
  if (decl.id.name === 'en' || decl.id.name === 'fa') { cat[decl.id.name] = {}; for (const p of decl.init.properties) cat[decl.id.name][p.key.value ?? p.key.name] = p.value.value; }
}
const queries = [
  'شروع تسک ناموفق',
  'برنچ مبنای پیش‌فرض',
  'قبل · HEAD',
  'بعد · Working tree',
  'حذف پروفایل',
  'گفت‌وگو با',
  'محلی',
  'پیش از commit',
  'git add',
  'بازبینی انسانی',
  'در حال پاسخ',
  'کارهای بعدی',
  'زمان اجرا',
  'توقف',
  'متوقف شد',
  'کپی پیام',
  'کپی پاسخ',
  'تغییرات commit‌نشده',
  'برنچ فعال',
  'ساخت یا سوییچ',
  'stash',
  'Setup تست',
  'مشاهده جزئیات',
  'خروجی کامل',
  'قبلی',
  'بعدی',
  'پنل ادمین',
  'کاربر عادی',
  'سوپرادمین',
  'دسترسی ندارید',
  'انصراف',
  'ساخت تیم',
  'نام کاربری مدیر',
  'رمز عبور مدیر',
  'با مدیر',
  'کاربران',
  'ویرایش مدیر',
  'نام نمایشی مدیر',
  'رمز عبور جدید',
  'وضعیت حساب',
  'اعضا',
  'نقش‌ها و دسترسی',
  'اسکوپ پروژه',
  'خروج',
  'شما',
];
for (const q of queries) {
  const hits = Object.entries(cat.fa).filter(([k, v]) => v.includes(q));
  console.log(`\n## ${q}`);
  for (const [k, v] of hits) console.log(`  ${k} | fa=${v} | en=${cat.en[k]}`);
}