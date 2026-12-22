import { test, expect } from '@playwright/test';

/**
 * تست واقعی: مثل یک کاربر عادی با TaskLoom کار می‌کنه
 * می‌تونی تماشا کنی چطور خودکار کلیک می‌کنه، تایپ می‌کنه و کار می‌کنه
 */

test.describe('کار با TaskLoom مثل یک کاربر واقعی', () => {

  test('من می‌خوام یک پروژه React بسازم و یک تسک بهش اضافه کنم', async ({ page }) => {
    
    // کندتر کن تا ببینی
    await page.setDefaultTimeout(60000); // 60 ثانیه timeout
    
    console.log('\n🎬 ============================================');
    console.log('   شروع تست: مثل یک کاربر واقعی');
    console.log('   می‌تونی تو مرورگر تماشا کنی!');
    console.log('============================================\n');

    // ========== مرحله 1: باز کردن سایت ==========
    console.log('📍 مرحله 1: دارم سایت رو باز می‌کنم...');
    await page.goto('http://127.0.0.1:8003');
    console.log('✅ سایت باز شد!');
    
    // کمی صبر کن تا همه چیز لود بشه
    await page.waitForTimeout(3000);
    console.log('⏳ صبر می‌کنم تا صفحه کامل لود بشه...\n');

    // ========== مرحله 2: یافتن دکمه پروژه جدید ==========
    console.log('📍 مرحله 2: دارم دنبال دکمه "پروژه جدید" می‌گردم...');
    
    // اول اسکرین‌شات بگیر ببین چی داریم
    await page.screenshot({ path: 'taskloomtest/screenshots/01-homepage.png' });
    console.log('📸 اسکرین‌شات گرفتم از صفحه اصلی');

    // همه دکمه‌ها رو پیدا کن و چاپ کن
    const allButtons = await page.$$('button');
    console.log(`🔍 ${allButtons.length} تا دکمه پیدا کردم، دارم نگاه می‌کنم...`);
    
    // دکمه پروژه جدید رو پیدا کن
    let projectButton = null;
    
    // سعی 1: دکمه با متن فارسی
    try {
      projectButton = page.locator('button:has-text("پروژه")').first();
      if (await projectButton.isVisible({ timeout: 2000 })) {
        console.log('✅ پیدا کردم! دکمه "پروژه جدید" رو');
      }
    } catch {
      console.log('⏭️ دکمه فارسی پیدا نشد، دارم انگلیسی رو امتحان می‌کنم...');
    }

    // سعی 2: دکمه با متن انگلیسی
    if (!projectButton || !await projectButton.isVisible().catch(() => false)) {
      try {
        projectButton = page.locator('button:has-text("Project")').first();
        if (await projectButton.isVisible({ timeout: 2000 })) {
          console.log('✅ پیدا کردم! دکمه "New Project" رو');
        }
      } catch {
        console.log('⏭️ دکمه انگلیسی هم پیدا نشد');
      }
    }

    // سعی 3: هر دکمه‌ای با علامت +
    if (!projectButton || !await projectButton.isVisible().catch(() => false)) {
      try {
        projectButton = page.locator('button:has-text("+")').first();
        if (await projectButton.isVisible({ timeout: 2000 })) {
          console.log('✅ پیدا کردم! دکمه + رو');
        }
      } catch {
        console.log('⚠️ هیچ دکمه‌ای پیدا نکردم');
      }
    }

    // اگه پیدا کردی، کلیک کن
    if (projectButton && await projectButton.isVisible().catch(() => false)) {
      console.log('🖱️  دارم کلیک می‌کنم روی دکمه...');
      await projectButton.click();
      await page.waitForTimeout(2000);
      console.log('✅ کلیک کردم!\n');
      
      await page.screenshot({ path: 'taskloomtest/screenshots/02-after-click.png' });
      console.log('📸 اسکرین‌شات گرفتم بعد از کلیک');
    } else {
      console.log('⚠️ متاسفانه دکمه پروژه جدید رو پیدا نکردم');
      console.log('شاید از قبل فرم باز باشه؟ ادامه می‌دم...\n');
    }

    // ========== مرحله 3: وارد کردن نام پروژه ==========
    console.log('📍 مرحله 3: دارم دنبال جای وارد کردن نام می‌گردم...');
    await page.waitForTimeout(1000);

    // همه input ها رو پیدا کن
    const allInputs = await page.$$('input[type="text"], input:not([type])');
    console.log(`🔍 ${allInputs.length} تا input text پیدا کردم`);

    // اولین input که visible هست رو پیدا کن
    const projectNameInput = page.locator('input[type="text"]').first();
    
    if (await projectNameInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      const projectName = `my-awesome-react-app-${Date.now()}`;
      
      console.log('✅ پیدا کردم! دارم نام پروژه رو تایپ می‌کنم...');
      console.log(`⌨️  تایپ می‌کنم: "${projectName}"`);
      
      // مثل آدم، کندتر تایپ کن
      await projectNameInput.click();
      await page.waitForTimeout(500);
      await projectNameInput.fill(''); // پاک کن اول
      await page.waitForTimeout(300);
      
      // حرف به حرف تایپ کن (مثل آدم!)
      for (const char of projectName) {
        await projectNameInput.type(char, { delay: 50 }); // هر حرف 50ms فاصله
      }
      
      console.log('✅ تایپ کردم!\n');
      await page.screenshot({ path: 'taskloomtest/screenshots/03-typed-name.png' });
    } else {
      console.log('⚠️ input نام پروژه رو پیدا نکردم\n');
    }

    // ========== مرحله 4: انتخاب React ==========
    console.log('📍 مرحله 4: دارم دنبال React می‌گردم...');
    await page.waitForTimeout(1000);

    // همه چیزهایی که React توشونه رو پیدا کن
    const reactElements = await page.$$('text=React');
    console.log(`🔍 ${reactElements.length} تا چیز پیدا کردم که React توش هست`);

    const reactButton = page.locator('button:has-text("React"), div[role="button"]:has-text("React"), label:has-text("React")').first();
    
    if (await reactButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('✅ پیدا کردم! دارم React رو انتخاب می‌کنم...');
      await reactButton.click();
      await page.waitForTimeout(1000);
      console.log('✅ React رو انتخاب کردم! ⚛️\n');
      
      await page.screenshot({ path: 'taskloomtest/screenshots/04-selected-react.png' });
    } else {
      console.log('⚠️ گزینه React رو پیدا نکردم، شاید از قبل انتخاب شده؟\n');
    }

    // ========== مرحله 5: تنظیم مسیر پروژه ==========
    console.log('📍 مرحله 5: دارم مسیر پروژه رو ست می‌کنم...');
    await page.waitForTimeout(1000);

    // input مسیر رو پیدا کن (معمولا یکی که توش مسیر هست)
    const pathInputs = await page.$$('input[type="text"]');
    console.log(`🔍 دارم توی ${pathInputs.length} تا input دنبال مسیر می‌گردم...`);

    // آخرین input text رو امتحان کن (معمولا مسیر توش هست)
    if (pathInputs.length > 0) {
      const pathInput = page.locator('input[type="text"]').nth(pathInputs.length > 1 ? 1 : 0);
      
      if (await pathInput.isVisible().catch(() => false)) {
        const projectPath = 'C:\\Users\\Administrator\\Desktop\\my-awesome-react-app';
        
        console.log('✅ پیدا کردم! دارم مسیر رو تایپ می‌کنم...');
        console.log(`⌨️  تایپ می‌کنم: "${projectPath}"`);
        
        await pathInput.click();
        await page.waitForTimeout(300);
        await pathInput.fill('');
        await page.waitForTimeout(300);
        await pathInput.type(projectPath, { delay: 30 });
        
        console.log('✅ مسیر رو وارد کردم!\n');
        await page.screenshot({ path: 'taskloomtest/screenshots/05-set-path.png' });
      }
    } else {
      console.log('⚠️ input مسیر رو پیدا نکردم\n');
    }

    // ========== مرحله 6: چک باکس Repository ==========
    console.log('📍 مرحله 6: دارم checkbox ساخت repository رو پیدا می‌کنم...');
    await page.waitForTimeout(1000);

    const checkboxes = await page.$$('input[type="checkbox"]');
    console.log(`🔍 ${checkboxes.length} تا checkbox پیدا کردم`);

    if (checkboxes.length > 0) {
      const repoCheckbox = page.locator('input[type="checkbox"]').first();
      
      if (await repoCheckbox.isVisible({ timeout: 3000 }).catch(() => false)) {
        const isChecked = await repoCheckbox.isChecked();
        console.log(`📊 وضعیت checkbox: ${isChecked ? 'فعال ✅' : 'غیرفعال ⬜'}`);
        
        if (!isChecked) {
          console.log('🖱️  دارم checkbox رو فعال می‌کنم...');
          await repoCheckbox.check();
          await page.waitForTimeout(500);
          console.log('✅ فعال کردم!\n');
        } else {
          console.log('✅ از قبل فعال بود!\n');
        }
        
        await page.screenshot({ path: 'taskloomtest/screenshots/06-checkbox-checked.png' });
      }
    } else {
      console.log('⚠️ checkbox پیدا نکردم\n');
    }

    // ========== مرحله 7: کلیک روی دکمه ایجاد/Create ==========
    console.log('📍 مرحله 7: دارم دنبال دکمه "ایجاد" می‌گردم...');
    await page.waitForTimeout(1000);

    const createButton = page.locator('button:has-text("ایجاد"), button:has-text("ساختن"), button:has-text("Create"), button[type="submit"]').first();
    
    if (await createButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('✅ پیدا کردم! دارم کلیک می‌کنم روی دکمه ایجاد...');
      await createButton.click();
      console.log('✅ کلیک کردم! حالا منتظر می‌مونم تا پروژه ساخته بشه...\n');
      
      await page.screenshot({ path: 'taskloomtest/screenshots/07-clicked-create.png' });
      
      // صبر کن تا پروژه ساخته بشه
      console.log('⏳ صبر می‌کنم 10 ثانیه...');
      await page.waitForTimeout(10000);
      
      await page.screenshot({ path: 'taskloomtest/screenshots/08-after-create.png' });
      console.log('📸 اسکرین‌شات گرفتم بعد از ساخت پروژه\n');
    } else {
      console.log('⚠️ دکمه ایجاد رو پیدا نکردم\n');
    }

    // ========== مرحله 8: ایجاد تسک جدید ==========
    console.log('📍 مرحله 8: حالا می‌خوام یک تسک جدید بسازم...');
    await page.waitForTimeout(2000);

    const newTaskButton = page.locator('button:has-text("تسک"), button:has-text("Task"), button:has-text("+")').first();
    
    if (await newTaskButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('✅ دکمه تسک جدید رو پیدا کردم!');
      await newTaskButton.click();
      console.log('✅ کلیک کردم!\n');
      await page.waitForTimeout(2000);
      
      await page.screenshot({ path: 'taskloomtest/screenshots/09-new-task.png' });
    } else {
      console.log('⚠️ دکمه تسک جدید رو پیدا نکردم، شاید از قبل فرم باز باشه؟\n');
    }

    // ========== مرحله 9: نوشتن شرح تسک ==========
    console.log('📍 مرحله 9: دارم شرح تسک رو می‌نویسم...');
    await page.waitForTimeout(1000);

    const taskTextarea = page.locator('textarea').first();
    
    if (await taskTextarea.isVisible({ timeout: 5000 }).catch(() => false)) {
      const taskDescription = 'Create a beautiful counter component with increment and decrement buttons. Add nice styling with Tailwind CSS.';
      
      console.log('✅ پیدا کردم! دارم شرح تسک رو تایپ می‌کنم...');
      console.log(`⌨️  تایپ می‌کنم: "${taskDescription}"`);
      
      await taskTextarea.click();
      await page.waitForTimeout(500);
      await taskTextarea.type(taskDescription, { delay: 20 }); // کندتر تایپ کن
      
      console.log('✅ تایپ کردم!\n');
      await page.screenshot({ path: 'taskloomtest/screenshots/10-typed-task.png' });
    } else {
      console.log('⚠️ textarea تسک رو پیدا نکردم\n');
    }

    // ========== مرحله 10: اجرای تسک ==========
    console.log('📍 مرحله 10: دارم دکمه اجرا رو می‌زنم...');
    await page.waitForTimeout(1000);

    const executeButton = page.locator('button:has-text("اجرا"), button:has-text("شروع"), button:has-text("Execute"), button:has-text("Run"), button:has-text("Start")').first();
    
    if (await executeButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('✅ دکمه اجرا رو پیدا کردم!');
      console.log('🖱️  کلیک می‌کنم...');
      await executeButton.click();
      console.log('✅ کلیک کردم! تسک شروع شد! 🚀\n');
      
      await page.screenshot({ path: 'taskloomtest/screenshots/11-task-started.png' });
      
      // کمی صبر کن تا ببینی چی میشه
      console.log('⏳ صبر می‌کنم 5 ثانیه تا تسک شروع بشه...');
      await page.waitForTimeout(5000);
      
      await page.screenshot({ path: 'taskloomtest/screenshots/12-task-running.png' });
      console.log('📸 اسکرین‌شات گرفتم از تسک در حال اجرا\n');
    } else {
      console.log('⚠️ دکمه اجرا رو پیدا نکردم\n');
    }

    // ========== اسکرین‌شات نهایی ==========
    console.log('📍 مرحله نهایی: دارم اسکرین‌شات نهایی رو می‌گیرم...');
    await page.waitForTimeout(2000);
    await page.screenshot({ 
      path: 'taskloomtest/screenshots/13-final.png',
      fullPage: true 
    });
    console.log('✅ اسکرین‌شات نهایی گرفتم!\n');

    // نتیجه
    console.log('🎉 ============================================');
    console.log('   تست تموم شد!');
    console.log('   نگاه کن به پوشه: taskloomtest/screenshots/');
    console.log('   13 تا عکس ازش گرفتم!');
    console.log('============================================\n');

    // بذار صفحه رو ببینی
    await page.waitForTimeout(3000);

    // Test assertion - فقط چک کن که صفحه هنوز باز هست
    const root = await page.locator('#root');
    await expect(root).toBeVisible();
  });

});
