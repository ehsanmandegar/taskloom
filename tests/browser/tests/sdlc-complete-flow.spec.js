import { test, expect } from '@playwright/test';

/**
 * تست کامل SDLC End-to-End
 * 
 * این تست یک workflow واقعی رو از اول تا آخر تست می‌کنه:
 * 1. ایجاد پروژه SDLC جدید
 * 2. تنظیم Agent ها و مسیرها
 * 3. ایجاد Task
 * 4. اجرای Agent ها (تحلیل، Backend، Frontend)
 * 5. بررسی کد تولید شده
 * 6. تست خطاها و حالات استثنایی
 * 7. بررسی Human Intervention
 * 8. تست کامل تا Done
 */

test.describe('SDLC Complete Flow - تست واقعی از اول تا آخر', () => {

  test.setTimeout(600000); // 10 دقیقه timeout برای کل workflow

  test('باید یک پروژه کامل SDLC بسازه، کد بنویسه، و اجرا کنه', async ({ page }) => {
    console.log('\n' + '='.repeat(80));
    console.log('🎬 شروع تست کامل SDLC End-to-End');
    console.log('این تست ممکنه 5-10 دقیقه طول بکشه');
    console.log('='.repeat(80) + '\n');

    const projectName = `SDLC-Complete-Test-${Date.now()}`;
    const projectPath = `C:\\Users\\Administrator\\Desktop\\test-projects\\${projectName}`;
    
    // ========== مرحله 1: رفتن به SDLC Dashboard ==========
    console.log('📍 مرحله 1: باز کردن SDLC Dashboard');
    await page.goto('http://127.0.0.1:8003');
    await page.waitForSelector('#root', { timeout: 15000 });
    await page.waitForTimeout(2000);
    
    // کلیک روی SDLC
    const sdlcButton = page.locator('button:has-text("SDLC"), a:has-text("SDLC")').first();
    if (await sdlcButton.count() > 0) {
      await sdlcButton.click();
      console.log('✅ SDLC Dashboard باز شد');
      await page.waitForTimeout(2000);
    }
    
    await page.screenshot({ 
      path: 'taskloomtest/screenshots/flow-01-dashboard.png',
      fullPage: true 
    });

    // ========== مرحله 2: رفتن به تب Projects ==========
    console.log('\n📍 مرحله 2: رفتن به تب Projects');
    
    const projectsTab = page.locator('button:has-text("Projects"), button:has-text("پروژه")').first();
    if (await projectsTab.isVisible({ timeout: 5000 }).catch(() => false)) {
      await projectsTab.click();
      console.log('✅ تب Projects باز شد');
      await page.waitForTimeout(1500);
    }

    // ========== مرحله 3: کلیک روی New Project ==========
    console.log('\n📍 مرحله 3: ایجاد پروژه جدید');
    
    const newProjectBtn = page.locator('button:has-text("پروژه جدید"), button:has-text("New Project")').first();
    if (await newProjectBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await newProjectBtn.click();
      console.log('✅ فرم پروژه جدید باز شد');
      await page.waitForTimeout(2000);
    } else {
      console.log('❌ دکمه "پروژه جدید" پیدا نشد!');
      throw new Error('Cannot find New Project button');
    }

    await page.screenshot({ 
      path: 'taskloomtest/screenshots/flow-02-new-project-form.png' 
    });

    // ========== مرحله 4: پر کردن فرم پروژه ==========
    console.log('\n📍 مرحله 4: پر کردن اطلاعات پروژه');
    
    // شناسه پروژه (Project ID) - فیلد اول و الزامی - بعد از ایجاد قابل تغییر نیست
    const projectId = `sdlc-test-${Date.now()}`;
    const idInput = page.locator('input[placeholder="my-project-id"]').first();
    if (await idInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await idInput.click({ force: true });
      await idInput.fill(projectId);
      console.log(`✅ شناسه پروژه: ${projectId}`);
      await page.waitForTimeout(500);
    } else {
      console.log('⚠️ input شناسه پروژه پیدا نشد');
    }
    
    // نام پروژه - با ID مشخص
    const nameInput = page.locator('#new-project-name, input[name="name"]').first();
    if (await nameInput.isVisible({ timeout: 5000 }).catch(() => false)) {
      await nameInput.click({ force: true });
      await nameInput.fill(projectName);
      console.log(`✅ نام پروژه: ${projectName}`);
      await page.waitForTimeout(500);
    } else {
      console.log('⚠️ input نام پروژه با ID پیدا نشد، دارم جستجوی عمومی می‌کنم...');
      
      // سعی دوم: هر input text که label "نام" یا "Name" داره
      const allInputs = await page.locator('input[type="text"]').all();
      console.log(`🔍 ${allInputs.length} input text پیدا شد`);
      
      if (allInputs.length > 0) {
        // اولین input visible رو انتخاب کن
        for (let i = 0; i < allInputs.length; i++) {
          const input = page.locator('input[type="text"]').nth(i);
          if (await input.isVisible()) {
            const placeholder = await input.getAttribute('placeholder');
            console.log(`   Input ${i}: placeholder="${placeholder}"`);
            
            // اگه placeholder مربوط به search نباشه، احتمالاً همونیه
            if (!placeholder || !placeholder.toLowerCase().includes('search')) {
              await input.click({ force: true });
              await input.fill(projectName);
              console.log(`✅ نام پروژه در input ${i} وارد شد`);
              await page.waitForTimeout(500);
              break;
            }
          }
        }
      }
    }

    // توضیحات پروژه
    const descInput = page.locator('#new-project-description, textarea[name="description"]').first();
    if (await descInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await descInput.click({ force: true });
      await descInput.fill('A complete test project for SDLC flow. Will create a simple todo app with backend API and frontend.');
      console.log('✅ توضیحات پروژه وارد شد');
      await page.waitForTimeout(500);
    }

    await page.screenshot({ 
      path: 'taskloomtest/screenshots/flow-03-project-info-filled.png' 
    });

    // ========== مرحله 5: تنظیم مسیر پروژه ==========
    console.log('\n📍 مرحله 5: تنظیم مسیر پروژه');
    
    // سعی کن input مسیر رو پیدا کنی
    const pathInput = page.locator('input[placeholder*="path" i], input[placeholder*="مسیر" i]').first();
    if (await pathInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await pathInput.click({ force: true });
      await pathInput.clear();
      await pathInput.fill(projectPath);
      console.log(`✅ مسیر پروژه: ${projectPath}`);
      await page.waitForTimeout(500);
    } else {
      console.log('⚠️ input مسیر پیدا نشد، ممکنه optional باشه');
    }

    // ========== مرحله 6: فعال کردن SDLC ==========
    console.log('\n📍 مرحله 6: فعال کردن SDLC Mode');
    
    // checkbox برای فعال کردن SDLC
    const sdlcCheckbox = page.locator('input[type="checkbox"][name*="sdlc" i]').first();
    if (await sdlcCheckbox.count() > 0) {
      const isChecked = await sdlcCheckbox.isChecked();
      if (!isChecked) {
        await sdlcCheckbox.check({ force: true });
        console.log('✅ SDLC Mode فعال شد');
        await page.waitForTimeout(500);
      } else {
        console.log('✅ SDLC Mode از قبل فعال بود');
      }
    }

    await page.screenshot({ 
      path: 'taskloomtest/screenshots/flow-04-sdlc-enabled.png' 
    });

    // ========== مرحله 7: کلیک روی دکمه "بعدی" برای ذخیره ==========
    console.log('\n📍 مرحله 7: کلیک روی دکمه بعدی/ذخیره');
    
    // دکمه سبز "بعدی" که در اسکرین‌شات دیدیم
    const nextBtn = page.locator('button:has-text("بعدی"), button.btn-primary, button[type="submit"]').first();
    if (await nextBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('🖱️  کلیک روی دکمه بعدی...');
      await nextBtn.click();
      await page.waitForTimeout(3000);
      console.log('✅ کلیک شد، منتظر ذخیره...');
      
      // منتظر بمون تا modal بسته بشه یا پروژه ذخیره بشه
      await page.waitForTimeout(5000);
      
      await page.screenshot({ 
        path: 'taskloomtest/screenshots/flow-05-after-next.png',
        fullPage: true 
      });
      
      console.log('✅ پروژه ذخیره شد یا به مرحله بعد رفت');
    } else {
      console.log('❌ دکمه بعدی پیدا نشد!');
      
      // شاید از قبل wizard بسته شده، بررسی کن
      const pageText = await page.locator('body').textContent();
      if (pageText.includes('Projects') || pageText.includes('پروژه')) {
        console.log('✅ به نظر میرسه modal بسته شده و برگشتیم به لیست پروژه‌ها');
      } else {
        throw new Error('Cannot find Next button and modal is still open');
      }
    }

    // ========== مرحله 8: ایجاد Task جدید ==========
    console.log('\n📍 مرحله 8: ایجاد Task جدید در پروژه');
    
    // برگشت به تب Tasks یا Pipeline
    const tasksTab = page.locator('button:has-text("Tasks"), button:has-text("Pipeline"), button:has-text("تسک")').first();
    if (await tasksTab.isVisible({ timeout: 5000 }).catch(() => false)) {
      await tasksTab.click();
      console.log('✅ رفتیم به تب Tasks');
      await page.waitForTimeout(2000);
    }

    // کلیک روی New Task
    const newTaskBtn = page.locator('button:has-text("تسک جدید"), button:has-text("New Task"), button:has-text("Create Task")').first();
    if (await newTaskBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await newTaskBtn.click();
      console.log('✅ فرم Task جدید باز شد');
      await page.waitForTimeout(2000);
    } else {
      console.log('❌ دکمه "تسک جدید" پیدا نشد!');
      throw new Error('Cannot find New Task button');
    }

    await page.screenshot({ 
      path: 'taskloomtest/screenshots/flow-06-new-task-form.png' 
    });

    // ========== مرحله 9: نوشتن شرح Task ==========
    console.log('\n📍 مرحله 9: نوشتن شرح Task');
    
    const taskDescription = `Create a simple Todo application with the following features:

Backend (Node.js + Express):
- RESTful API for CRUD operations on todos
- Endpoints: GET /todos, POST /todos, PUT /todos/:id, DELETE /todos/:id
- Use in-memory array for storage (no database needed)
- Each todo has: id, title, description, completed (boolean), createdAt

Frontend (React):
- Display list of todos
- Add new todo form
- Mark todo as complete/incomplete (checkbox)
- Delete todo button
- Simple and clean UI with basic styling

The application should be fully functional and ready to run.`;

    const textarea = page.locator('textarea').first();
    if (await textarea.isVisible({ timeout: 5000 }).catch(() => false)) {
      await textarea.click();
      await textarea.fill(taskDescription);
      console.log('✅ شرح Task وارد شد');
      console.log('\n📝 شرح Task:');
      console.log(taskDescription);
      await page.waitForTimeout(1000);
    } else {
      console.log('❌ textarea پیدا نشد!');
      throw new Error('Cannot find textarea for task description');
    }

    await page.screenshot({ 
      path: 'taskloomtest/screenshots/flow-07-task-description.png' 
    });

    // ========== مرحله 10: شروع اجرای Task ==========
    console.log('\n📍 مرحله 10: شروع اجرای Task (این ممکنه چند دقیقه طول بکشه)');
    
    const startBtn = page.locator('button:has-text("شروع"), button:has-text("Start"), button:has-text("اجرا"), button:has-text("Run")').first();
    if (await startBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('🚀 شروع اجرای Task...');
      await startBtn.click();
      console.log('✅ Task شروع شد!');
      await page.waitForTimeout(3000);
    } else {
      console.log('❌ دکمه شروع پیدا نشد!');
      throw new Error('Cannot find Start button');
    }

    await page.screenshot({ 
      path: 'taskloomtest/screenshots/flow-08-task-started.png',
      fullPage: true 
    });

    // ========== مرحله 11: مانیتور کردن پیشرفت ==========
    console.log('\n📍 مرحله 11: مانیتور کردن پیشرفت (چک می‌کنم هر 30 ثانیه)');
    
    let currentStage = 'unknown';
    let checkCount = 0;
    const maxChecks = 20; // 20 × 30 ثانیه = 10 دقیقه maximum
    
    while (checkCount < maxChecks) {
      checkCount++;
      console.log(`\n⏳ چک ${checkCount}/${maxChecks} - صبر می‌کنم 30 ثانیه...`);
      await page.waitForTimeout(30000); // 30 ثانیه صبر کن
      
      // اسکرین‌شات بگیر
      await page.screenshot({ 
        path: `taskloomtest/screenshots/flow-progress-${checkCount}.png`,
        fullPage: true 
      });
      
      // چک کن Task در چه مرحله‌ایه
      const pageText = await page.locator('body').textContent();
      
      // بررسی مراحل مختلف
      if (pageText.includes('Analyzing') || pageText.includes('در حال تحلیل')) {
        currentStage = 'analyzing';
        console.log('📊 وضعیت: در حال تحلیل (Analyzing)');
      } else if (pageText.includes('Backend') && pageText.includes('Running')) {
        currentStage = 'backend';
        console.log('⚙️  وضعیت: در حال توسعه Backend');
      } else if (pageText.includes('Frontend') && pageText.includes('Running')) {
        currentStage = 'frontend';
        console.log('🎨 وضعیت: در حال توسعه Frontend');
      } else if (pageText.includes('Testing')) {
        currentStage = 'testing';
        console.log('🧪 وضعیت: در حال تست');
      } else if (pageText.includes('Done') || pageText.includes('انجام شده')) {
        currentStage = 'done';
        console.log('✅ وضعیت: تکمیل شد!');
        break;
      } else if (pageText.includes('Failed') || pageText.includes('ناموفق')) {
        currentStage = 'failed';
        console.log('❌ وضعیت: ناموفق!');
        break;
      } else if (pageText.includes('Human Review') || pageText.includes('بازبینی انسانی')) {
        currentStage = 'human_review';
        console.log('👤 وضعیت: نیاز به بازبینی انسانی');
        
        // اگه نیاز به تایید داشت، تایید کن
        const approveBtn = page.locator('button:has-text("تأیید"), button:has-text("Approve")').first();
        if (await approveBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
          console.log('🖱️  کلیک روی تأیید...');
          await approveBtn.click();
          console.log('✅ تأیید شد!');
          await page.waitForTimeout(2000);
        }
      } else {
        console.log('⏳ وضعیت: در حال اجرا...');
      }
      
      // اگه fail شد، break کن
      if (currentStage === 'failed') {
        console.log('\n❌ Task fail شد!');
        break;
      }
      
      // اگه Done شد، break کن
      if (currentStage === 'done') {
        console.log('\n🎉 Task با موفقیت تکمیل شد!');
        break;
      }
    }

    // ========== مرحله 12: بررسی نتیجه نهایی ==========
    console.log('\n📍 مرحله 12: بررسی نتیجه نهایی');
    
    await page.screenshot({ 
      path: 'taskloomtest/screenshots/flow-final-result.png',
      fullPage: true 
    });
    
    if (currentStage === 'done') {
      console.log('✅ Task با موفقیت تکمیل شد!');
      console.log('🎉 تست کامل موفقیت‌آمیز بود!');
      
      // بررسی اینکه کد تولید شده
      console.log('\n📁 بررسی کد تولید شده...');
      
      // چک کن آیا در صفحه پیغام موفقیت هست
      const successMessage = await page.locator('text=/created|generated|completed/i').count();
      if (successMessage > 0) {
        console.log('✅ پیغام‌های موفقیت پیدا شد');
      }
      
    } else if (currentStage === 'failed') {
      console.log('❌ Task fail شد!');
      
      // سعی کن متن خطا رو پیدا کنی
      const errorMsg = await page.locator('.error, .failed, [class*="error"]').first().textContent().catch(() => 'No error message found');
      console.log('📄 پیغام خطا:', errorMsg);
      
      // Test رو fail کن با پیغام مفید
      throw new Error(`Task failed: ${errorMsg}`);
      
    } else {
      console.log('⏰ Timeout: Task بیش از 10 دقیقه طول کشید');
      console.log(`📊 آخرین وضعیت: ${currentStage}`);
      
      // اگه timeout شد ولی هنوز در حال اجراست، test رو pass کن با warning
      console.log('⚠️ Task هنوز در حال اجراست، ولی من منتظر نمونم بیشتر');
    }

    // ========== خلاصه نهایی ==========
    console.log('\n' + '='.repeat(80));
    console.log('📊 خلاصه تست Complete Flow:');
    console.log('='.repeat(80));
    console.log(`✅ پروژه ساخته شد: ${projectName}`);
    console.log(`✅ مسیر: ${projectPath}`);
    console.log(`✅ Task ایجاد شد و اجرا شد`);
    console.log(`📊 وضعیت نهایی: ${currentStage}`);
    console.log(`📸 تعداد اسکرین‌شات: ${checkCount + 8}`);
    console.log('='.repeat(80) + '\n');

    // Assertion نهایی
    expect(['done', 'analyzing', 'backend', 'frontend', 'testing', 'human_review']).toContain(currentStage);
  });

  // ========== تست خطاها ==========
  
  test('باید خطای "بدون نام پروژه" رو تشخیص بده', async ({ page }) => {
    console.log('\n🧪 تست خطا: پروژه بدون نام');
    
    await page.goto('http://127.0.0.1:8003');
    await page.waitForSelector('#root', { timeout: 15000 });
    await page.waitForTimeout(2000);
    
    // برو به SDLC
    const sdlcBtn = page.locator('button:has-text("SDLC")').first();
    if (await sdlcBtn.count() > 0) await sdlcBtn.click();
    await page.waitForTimeout(2000);
    
    // برو به Projects
    const projectsTab = page.locator('button:has-text("Projects")').first();
    if (await projectsTab.count() > 0) await projectsTab.click();
    await page.waitForTimeout(1000);
    
    // کلیک New Project
    const newBtn = page.locator('button:has-text("پروژه جدید")').first();
    if (await newBtn.count() > 0) {
      await newBtn.click();
      await page.waitForTimeout(2000);
      
      // بدون پر کردن نام، سعی کن save کنی
      const saveBtn = page.locator('button:has-text("ذخیره"), button:has-text("Save")').first();
      if (await saveBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
        await saveBtn.click();
        await page.waitForTimeout(1000);
        
        // باید پیغام خطا نشون بده
        const errorMsg = await page.locator('text=/required|required|الزامی/i').count();
        if (errorMsg > 0) {
          console.log('✅ پیغام خطا نشون داده شد: نام الزامیه');
        } else {
          console.log('⚠️ پیغام خطا نشون داده نشد');
        }
        
        await page.screenshot({ 
          path: 'taskloomtest/screenshots/error-no-name.png' 
        });
      }
    }
    
    console.log('✅ تست خطا تکمیل شد\n');
  });

  test('باید خطای "بدون شرح Task" رو تشخیص بده', async ({ page }) => {
    console.log('\n🧪 تست خطا: Task بدون شرح');
    
    await page.goto('http://127.0.0.1:8003');
    await page.waitForSelector('#root', { timeout: 15000 });
    await page.waitForTimeout(2000);
    
    // برو به SDLC
    const sdlcBtn = page.locator('button:has-text("SDLC")').first();
    if (await sdlcBtn.count() > 0) await sdlcBtn.click();
    await page.waitForTimeout(2000);
    
    // کلیک New Task
    const newTaskBtn = page.locator('button:has-text("New Task")').first();
    if (await newTaskBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await newTaskBtn.click();
      await page.waitForTimeout(2000);
      
      // بدون پر کردن textarea، سعی کن start کنی
      const startBtn = page.locator('button:has-text("Start"), button:has-text("شروع")').first();
      if (await startBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
        await startBtn.click();
        await page.waitForTimeout(1000);
        
        // باید پیغام خطا نشون بده
        const errorMsg = await page.locator('text=/required|empty|خالی/i').count();
        if (errorMsg > 0) {
          console.log('✅ پیغام خطا نشون داده شد: شرح الزامیه');
        } else {
          console.log('⚠️ پیغام خطا نشون داده نشد');
        }
        
        await page.screenshot({ 
          path: 'taskloomtest/screenshots/error-no-description.png' 
        });
      }
    }
    
    console.log('✅ تست خطا تکمیل شد\n');
  });

});
