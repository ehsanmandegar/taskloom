import { parse } from '@babel/parser';
import fs from 'node:fs';
const src = fs.readFileSync('src/i18n.ts', 'utf8');
const ast = parse(src, { sourceType: 'module', plugins: ['typescript'] });
const cat = {};
for (const node of ast.program.body) if (node.type === 'VariableDeclaration') for (const decl of node.declarations) {
  if (decl.id.name === 'en' || decl.id.name === 'fa') { cat[decl.id.name] = {}; for (const p of decl.init.properties) cat[decl.id.name][p.key.value ?? p.key.name] = p.value.value; }
}
const queries = ['توقف','متوقف شد','کپی پیام','کپی پاسخ','تغییرات commit‌نشده','برنچ فعال','ساخت یا سوییچ','stash','Setup تست','مشاهده جزئیات','خروجی کامل آخرین','قبلی','بعدی','پنل ادمین','کاربر عادی','سوپرادمین','دسترسی ندارید','انصراف','ساخت تیم','نام کاربری مدیر','رمز عبور مدیر','با مدیر','کاربران','ویرایش مدیر','نام نمایشی مدیر','رمز عبور جدید','وضعیت حساب','اعضا','نقش‌ها و دسترسی','اسکوپ پروژه','خروج'];
for (const q of queries) {
  const hits = Object.entries(cat.fa).filter(([k, v]) => v.includes(q) && v.length < 90).slice(0, 5);
  console.log(`## ${q}: ${hits.map(([k, v]) => `${k}="${v}"`).join(' ;; ')}`);
}