# ۳ · رابط کاربری

نقطهٔ ورود [main.jsx](../../../frontend/src/main.jsx) است. فایل‌های جدول در [frontend/src](../../../frontend/src/) هستند. در قابلیت‌هایی که دو فایل هم‌نام دارند، قرارداد داده را از js و رفتار صفحه را از jsx دنبال کنید.

| کار کاربر | مسیر بررسی |
|---|---|
| ورود و مدیریت تیم | auth.js، team_admin.jsx، team_admin.css |
| ساخت پروژه از گفت‌وگو | project_conversation.jsx، project_builder.js، project_builder.jsx، project_creation_review.jsx، project_creation_progress.jsx |
| انتخاب فناوری و مخزن | technology_selector.jsx، repository_strategy.jsx، gitlab_branch_picker.jsx |
| ساخت کار با Jira | create_task.jsx، create_task.js، dashboard.jsx |
| تنظیم مدل و اجرا | ai_configuration.jsx، ai_provider_config.jsx، combo_management.jsx، execution_config_panel.jsx، api_client.js |
| پیگیری و بازبینی | sdlc_dashboard.jsx، sdlc_pipeline_view.jsx، workflow_stages.jsx، stage_reviews.jsx |
| انتشار | git_tasks.jsx، release_management.jsx، releases.js |

## نمونهٔ عیب‌یابی فرم

در [create_task.js](../../../frontend/src/create_task.js) تابع apiError مقدار detail متنی، آرایهٔ خطاهای اعتبارسنجی و شیء دارای message را تبدیل می‌کند. هنگام اضافه‌کردن فیلد، نام آن را از payload تا loc در پاسخ ۴۲۲ دنبال کنید. برای بررسی خطا و حفظ ورودی کاربر، [تست فرم](../../../frontend/src/create_task.test.jsx) را ببینید.

[auth.js](../../../frontend/src/auth.js) نشست را با کلید taskloom.session.v1 می‌خواند. اگر صفحه پس از refresh متفاوت است، درخواست /api/auth/me و دسترسی مرورگر به localStorage را بررسی کنید. [api_client.js](../../../frontend/src/api_client.js) درخواست‌های /api/execution را می‌سازد.

## زبان و ظاهر

رشته‌ها در [i18n.ts](../../../frontend/src/i18n.ts)، انتخاب زبان در language_selector.jsx و زمینهٔ ترجمه در translation_context.jsx قرار دارند. برای کنترل مشترک از ui.jsx شروع کنید. هنگام تغییر CSS، design.css، styles.css و فایل همان صفحه را بررسی کنید. متن فارسی بلند، شناسهٔ لاتین و حرکت با صفحه‌کلید را در هر دو جهت صفحه امتحان کنید.

[فهرست کتاب](../README.md) · [درخت](../tree.md) · [نمایهٔ API](../api.md)
