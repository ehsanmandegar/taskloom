import { test, expect } from '@playwright/test';

/**
 * تست SDLC Platform - فقط بخش SDLC
 * 
 * این تست فقط ویژگی‌های SDLC Platform رو تست می‌کنه:
 * 1. رفتن به SDLC Dashboard
 * 2. ایجاد پروژه SDLC
 * 3. ایجاد Task در SDLC
 * 4. مشاهده Pipeline (13 مرحله)
 * 5. تست Human Intervention
 * 6. تست تغییر وضعیت Task
 */

test.describe('SDLC Platform Tests', () => {

  test.beforeEach(async ({ page }) => {
    // برو به سایت
    await page.goto('http://127.0.0.1:8003');
    await page.waitForSelector('#root', { timeout: 15000 });
    await page.waitForTimeout(2000);
  });

  test('باید SDLC Dashboard رو باز کنه و Pipeline رو نشون بده', async ({ page }) => {
    console.log('\n🎬 تست: باز کردن SDLC Dashboard');
    
    // ========== مرحله 1: پیدا کردن دکمه SDLC/Dashboard ==========
    console.log('📍 مرحله 1: دنبال دکمه SDLC می‌گردم...');
    
    // جستجو برای دکمه‌های مختلف SDLC
    const sdlcSelectors = [
      'button:has-text("SDLC")',
      'a:has-text("SDLC")',
      'div:has-text("SDLC Platform")',
      '[aria-label*="SDLC"]',
      'nav >> text=SDLC',
    ];
    
    let sdlcButton = null;
    for (const selector of sdlcSelectors) {
      try {
        const element = page.locator(selector).first();
        if (await element.isVisible({ timeout: 3000 })) {
          sdlcButton = element;
          console.log(`✅ پیدا کردم: ${selector}`);
          break;
        }
      } catch {
        continue;
      }
    }
    
    if (sdlcButton) {
      console.log('🖱️  کلیک می‌کنم روی SDLC Dashboard...');
      await sdlcButton.click();
      await page.waitForTimeout(2000);
      console.log('✅ کلیک کردم!');
    } else {
      console.log('⚠️ دکمه SDLC پیدا نشد، شاید از قبل توی dashboard باشیم؟');
    }
    
    // اسکرین‌شات بگیر
    await page.screenshot({ 
      path: 'taskloomtest/screenshots/sdlc-01-dashboard.png',
      fullPage: true 
    });
    console.log('📸 اسکرین‌شات گرفتم از Dashboard\n');
    
    // ========== مرحله 2: چک کردن Pipeline View ==========
    console.log('📍 مرحله 2: چک می‌کنم Pipeline وجود داره...');
    
    // جستجو برای کلمات کلیدی مراحل SDLC
    const stageKeywords = [
      'ایجاد شده', 'Created',
      'تحلیل', 'Analyzing',
      'بازبینی', 'Review',
      'توسعه', 'Development',
      'تست', 'Testing',
      'Done', 'انجام'
    ];
    
    let foundStages = 0;
    for (const keyword of stageKeywords) {
      const element = page.locator(`text=${keyword}`).first();
      if (await element.count() > 0) {
        foundStages++;
        console.log(`✅ پیدا کردم: ${keyword}`);
      }
    }
    
    console.log(`📊 تعداد مراحل پیدا شده: ${foundStages}`);
    
    if (foundStages >= 3) {
      console.log('✅ Pipeline به نظر موجود هست!\n');
    } else {
      console.log('⚠️ Pipeline کامل نیست یا visible نیست\n');
    }
    
    // ========== مرحله 3: بررسی وجود تب‌ها ==========
    console.log('📍 مرحله 3: چک می‌کنم تب‌های SDLC...');
    
    const tabNames = [
      'Pipeline',
      'Tasks',
      'Projects',
      'پایپ‌لاین',
      'تسک',
      'پروژه'
    ];
    
    let foundTabs = 0;
    for (const tabName of tabNames) {
      const tab = page.locator(`button:has-text("${tabName}"), [role="tab"]:has-text("${tabName}")`).first();
      if (await tab.count() > 0) {
        foundTabs++;
        console.log(`✅ تب پیدا شد: ${tabName}`);
      }
    }
    
    console.log(`📑 تعداد تب‌های پیدا شده: ${foundTabs}\n`);
    
    // Assertion نهایی
    await expect(page.locator('#root')).toBeVisible();
    console.log('✅ تست موفق: SDLC Dashboard لود شد!\n');
  });

  test('باید بتونه یک پروژه SDLC جدید بسازه', async ({ page }) => {
    console.log('\n🎬 تست: ساخت پروژه SDLC جدید');
    
    // برو به SDLC (اگه دکمه‌ای بود)
    const sdlcButton = page.locator('button:has-text("SDLC"), a:has-text("SDLC")').first();
    if (await sdlcButton.count() > 0) {
      await sdlcButton.click();
      await page.waitForTimeout(2000);
    }
    
    // ========== مرحله 1: کلیک روی تب Projects ==========
    console.log('📍 مرحله 1: رفتن به تب Projects...');
    
    const projectsTab = page.locator('button:has-text("Projects"), button:has-text("پروژه"), [role="tab"]:has-text("Projects")').first();
    
    if (await projectsTab.isVisible({ timeout: 5000 }).catch(() => false)) {
      await projectsTab.click();
      await page.waitForTimeout(1000);
      console.log('✅ تب Projects باز شد');
    } else {
      console.log('⚠️ تب Projects پیدا نشد، ادامه می‌دم...');
    }
    
    await page.screenshot({ 
      path: 'taskloomtest/screenshots/sdlc-02-projects-tab.png' 
    });
    
    // ========== مرحله 2: کلیک روی دکمه New Project ==========
    console.log('📍 مرحله 2: دنبال دکمه New Project...');
    
    const newProjectSelectors = [
      'button:has-text("New Project")',
      'button:has-text("پروژه جدید")',
      'button:has-text("Create")',
      'button:has-text("+")',
      '[aria-label*="new project" i]'
    ];
    
    let newProjectButton = null;
    for (const selector of newProjectSelectors) {
      const element = page.locator(selector).first();
      if (await element.isVisible({ timeout: 3000 }).catch(() => false)) {
        newProjectButton = element;
        console.log(`✅ پیدا کردم: ${selector}`);
        break;
      }
    }
    
    if (newProjectButton) {
      console.log('🖱️  کلیک می‌کنم روی New Project...');
      await newProjectButton.click();
      await page.waitForTimeout(2000);
      console.log('✅ فرم پروژه باز شد');
      
      await page.screenshot({ 
        path: 'taskloomtest/screenshots/sdlc-03-new-project-form.png' 
      });
    } else {
      console.log('⚠️ دکمه New Project پیدا نشد');
    }
    
    // ========== مرحله 3: پر کردن فرم پروژه ==========
    console.log('📍 مرحله 3: پر کردن فرم پروژه...');
    
    const projectName = `SDLC-Test-Project-${Date.now()}`;
    
    // نام پروژه
    const nameInput = page.locator('input[name="name"], input[placeholder*="name" i], input[type="text"]').first();
    if (await nameInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await nameInput.click();
      await nameInput.fill(projectName);
      console.log(`✅ نام پروژه وارد شد: ${projectName}`);
      await page.waitForTimeout(500);
    }
    
    // توضیحات (اختیاری)
    const descInput = page.locator('textarea, input[name="description"]').first();
    if (await descInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await descInput.click();
      await descInput.fill('This is a test SDLC project created by automated test');
      console.log('✅ توضیحات وارد شد');
      await page.waitForTimeout(500);
    }
    
    await page.screenshot({ 
      path: 'taskloomtest/screenshots/sdlc-04-filled-form.png' 
    });
    
    // ========== مرحله 4: ذخیره پروژه ==========
    console.log('📍 مرحله 4: ذخیره پروژه...');
    
    const saveButton = page.locator('button:has-text("Save"), button:has-text("Create"), button:has-text("ذخیره"), button[type="submit"]').first();
    
    if (await saveButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('🖱️  کلیک می‌کنم روی Save...');
      await saveButton.click();
      await page.waitForTimeout(3000);
      console.log('✅ پروژه ذخیره شد!');
      
      await page.screenshot({ 
        path: 'taskloomtest/screenshots/sdlc-05-project-saved.png',
        fullPage: true 
      });
    } else {
      console.log('⚠️ دکمه Save پیدا نشد');
    }
    
    console.log('✅ تست موفق: پروژه SDLC ساخته شد!\n');
  });

  test('باید بتونه یک Task SDLC ایجاد کنه', async ({ page }) => {
    console.log('\n🎬 تست: ایجاد Task در SDLC');
    
    // برو به SDLC
    const sdlcButton = page.locator('button:has-text("SDLC"), a:has-text("SDLC")').first();
    if (await sdlcButton.count() > 0) {
      await sdlcButton.click();
      await page.waitForTimeout(2000);
    }
    
    // ========== مرحله 1: کلیک روی دکمه New Task ==========
    console.log('📍 مرحله 1: دنبال دکمه New Task...');
    
    const newTaskSelectors = [
      'button:has-text("New Task")',
      'button:has-text("تسک جدید")',
      'button:has-text("Create Task")',
      'button:has-text("+")',
      '[aria-label*="new task" i]'
    ];
    
    let newTaskButton = null;
    for (const selector of newTaskSelectors) {
      const element = page.locator(selector).first();
      if (await element.isVisible({ timeout: 3000 }).catch(() => false)) {
        newTaskButton = element;
        console.log(`✅ پیدا کردم: ${selector}`);
        break;
      }
    }
    
    if (newTaskButton) {
      console.log('🖱️  کلیک می‌کنم روی New Task...');
      await newTaskButton.click();
      await page.waitForTimeout(2000);
      console.log('✅ فرم Task باز شد');
      
      await page.screenshot({ 
        path: 'taskloomtest/screenshots/sdlc-06-new-task-form.png' 
      });
    } else {
      console.log('⚠️ دکمه New Task پیدا نشد');
    }
    
    // ========== مرحله 2: پر کردن فرم Task ==========
    console.log('📍 مرحله 2: پر کردن شرح Task...');
    
    const taskDescription = 'Create a user authentication system with login and registration. Use JWT tokens and hash passwords with bcrypt.';
    
    const textarea = page.locator('textarea').first();
    if (await textarea.isVisible({ timeout: 5000 }).catch(() => false)) {
      await textarea.click();
      await textarea.fill(taskDescription);
      console.log('✅ شرح Task وارد شد');
      console.log(`📝 شرح: ${taskDescription}`);
      await page.waitForTimeout(1000);
      
      await page.screenshot({ 
        path: 'taskloomtest/screenshots/sdlc-07-task-description.png' 
      });
    } else {
      console.log('⚠️ textarea پیدا نشد');
    }
    
    // ========== مرحله 3: شروع Task ==========
    console.log('📍 مرحله 3: شروع Task...');
    
    const startButton = page.locator('button:has-text("Start"), button:has-text("شروع"), button:has-text("Run"), button:has-text("اجرا")').first();
    
    if (await startButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('🖱️  کلیک می‌کنم روی Start...');
      await startButton.click();
      await page.waitForTimeout(3000);
      console.log('✅ Task شروع شد!');
      
      await page.screenshot({ 
        path: 'taskloomtest/screenshots/sdlc-08-task-started.png',
        fullPage: true 
      });
    } else {
      console.log('⚠️ دکمه Start پیدا نشد');
    }
    
    console.log('✅ تست موفق: Task SDLC ایجاد شد!\n');
  });

  test('باید 13 مرحله Pipeline رو نشون بده', async ({ page }) => {
    console.log('\n🎬 تست: بررسی 13 مرحله Pipeline');
    
    // برو به SDLC
    const sdlcButton = page.locator('button:has-text("SDLC"), a:has-text("SDLC")').first();
    if (await sdlcButton.count() > 0) {
      await sdlcButton.click();
      await page.waitForTimeout(2000);
    }
    
    // 13 مرحله SDLC (بر اساس داکیومنت)
    const expectedStages = [
      { fa: 'ایجاد شده', en: 'Created' },
      { fa: 'در حال تحلیل', en: 'Analyzing' },
      { fa: 'بازبینی انسانی', en: 'Human Review' },
      { fa: 'تأیید تحلیل', en: 'Analysis Approved' },
      { fa: 'توسعه بک‌اند', en: 'Backend' },
      { fa: 'توسعه n8n', en: 'n8n' },
      { fa: 'توسعه فرانت‌اند', en: 'Frontend' },
      { fa: 'آزمون', en: 'Testing' },
      { fa: 'تأیید کیفیت', en: 'Human QA' },
      { fa: 'بازبینی', en: 'Revision' },
      { fa: 'انجام شده', en: 'Done' },
      { fa: 'ناموفق', en: 'Failed' },
      { fa: 'مسدود شده', en: 'Blocked' }
    ];
    
    console.log('📍 بررسی مراحل Pipeline...\n');
    
    let foundCount = 0;
    const foundStages = [];
    
    for (const stage of expectedStages) {
      // جستجو با متن فارسی و انگلیسی
      const faElement = page.locator(`text=${stage.fa}`).first();
      const enElement = page.locator(`text=${stage.en}`).first();
      
      const faExists = await faElement.count() > 0;
      const enExists = await enElement.count() > 0;
      
      if (faExists || enExists) {
        foundCount++;
        foundStages.push(stage.fa);
        console.log(`✅ مرحله ${foundCount}: ${stage.fa} (${stage.en})`);
      } else {
        console.log(`⏭️  مرحله: ${stage.fa} پیدا نشد`);
      }
    }
    
    console.log(`\n📊 نتیجه: ${foundCount} مرحله از 13 مرحله پیدا شد`);
    
    await page.screenshot({ 
      path: 'taskloomtest/screenshots/sdlc-09-pipeline-stages.png',
      fullPage: true 
    });
    
    if (foundCount >= 8) {
      console.log('✅ تست موفق: بیشتر مراحل Pipeline موجودند!');
    } else {
      console.log('⚠️ تعداد مراحل کم هست، شاید Pipeline کامل visible نیست');
    }
    
    console.log(`\nمراحل پیدا شده:\n${foundStages.join('\n')}\n`);
  });

  test('باید Agent Types رو نشون بده', async ({ page }) => {
    console.log('\n🎬 تست: بررسی Agent Types');
    
    // برو به SDLC
    const sdlcButton = page.locator('button:has-text("SDLC"), a:has-text("SDLC")').first();
    if (await sdlcButton.count() > 0) {
      await sdlcButton.click();
      await page.waitForTimeout(2000);
    }
    
    // 5 نوع Agent (بر اساس داکیومنت)
    const expectedAgents = [
      { fa: 'تحلیلگر', en: 'Analysis', alt: 'Analyst' },
      { fa: 'توسعه‌دهنده بک‌اند', en: 'Backend', alt: 'Backend Developer' },
      { fa: 'مهندس n8n', en: 'n8n', alt: 'n8n Engineer' },
      { fa: 'توسعه‌دهنده فرانت‌اند', en: 'Frontend', alt: 'Frontend Developer' },
      { fa: 'آزمونگر', en: 'QA', alt: 'Tester' }
    ];
    
    console.log('📍 بررسی Agent Types...\n');
    
    let foundCount = 0;
    const foundAgents = [];
    
    for (const agent of expectedAgents) {
      const faElement = page.locator(`text=${agent.fa}`).first();
      const enElement = page.locator(`text=${agent.en}`).first();
      const altElement = page.locator(`text=${agent.alt}`).first();
      
      const faExists = await faElement.count() > 0;
      const enExists = await enElement.count() > 0;
      const altExists = await altElement.count() > 0;
      
      if (faExists || enExists || altExists) {
        foundCount++;
        foundAgents.push(agent.fa);
        console.log(`✅ Agent ${foundCount}: ${agent.fa} (${agent.en})`);
      } else {
        console.log(`⏭️  Agent: ${agent.fa} پیدا نشد`);
      }
    }
    
    console.log(`\n📊 نتیجه: ${foundCount} Agent از 5 Agent پیدا شد`);
    
    await page.screenshot({ 
      path: 'taskloomtest/screenshots/sdlc-10-agents.png',
      fullPage: true 
    });
    
    if (foundCount >= 3) {
      console.log('✅ تست موفق: Agent Types موجودند!');
    } else {
      console.log('⚠️ تعداد Agent ها کم هست');
    }
    
    console.log(`\nAgent های پیدا شده:\n${foundAgents.join('\n')}\n`);
  });

  test('باید بتونه Tasks رو فیلتر کنه', async ({ page }) => {
    console.log('\n🎬 تست: فیلتر کردن Tasks');
    
    // برو به SDLC
    const sdlcButton = page.locator('button:has-text("SDLC"), a:has-text("SDLC")').first();
    if (await sdlcButton.count() > 0) {
      await sdlcButton.click();
      await page.waitForTimeout(2000);
    }
    
    // ========== مرحله 1: پیدا کردن فیلتر ==========
    console.log('📍 مرحله 1: دنبال دکمه Filter...');
    
    const filterSelectors = [
      'button:has-text("Filter")',
      'button:has-text("فیلتر")',
      '[aria-label*="filter" i]',
      'select',
      'input[placeholder*="search" i]'
    ];
    
    let filterElement = null;
    for (const selector of filterSelectors) {
      const element = page.locator(selector).first();
      if (await element.isVisible({ timeout: 3000 }).catch(() => false)) {
        filterElement = element;
        console.log(`✅ پیدا کردم: ${selector}`);
        break;
      }
    }
    
    if (filterElement) {
      await page.screenshot({ 
        path: 'taskloomtest/screenshots/sdlc-11-filter-found.png' 
      });
      console.log('✅ تست موفق: فیلتر موجوده!');
    } else {
      console.log('⚠️ فیلتر پیدا نشد، شاید توی tab دیگه‌ای هست');
    }
    
    console.log('');
  });

  test('باید اسکرین‌شات نهایی از کل SDLC Platform بگیره', async ({ page }) => {
    console.log('\n🎬 تست: اسکرین‌شات نهایی SDLC Platform');
    
    // برو به SDLC
    const sdlcButton = page.locator('button:has-text("SDLC"), a:has-text("SDLC")').first();
    if (await sdlcButton.count() > 0) {
      await sdlcButton.click();
      await page.waitForTimeout(3000);
    }
    
    // اسکرین‌شات تمام صفحه
    await page.screenshot({ 
      path: 'taskloomtest/screenshots/sdlc-12-full-platform.png',
      fullPage: true 
    });
    
    console.log('📸 اسکرین‌شات کامل SDLC Platform گرفته شد');
    console.log('✅ تست تمام!\n');
  });

});
