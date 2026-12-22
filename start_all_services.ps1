# اسکریپت راه‌اندازی تمام سرویس‌های TaskLoom

Write-Host "================================" -ForegroundColor Cyan
Write-Host "🚀 راه‌اندازی TaskLoom Services" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# بررسی Ollama
Write-Host "1️⃣  بررسی Ollama..." -ForegroundColor Yellow
$ollamaRunning = $false
try {
    $response = Invoke-WebRequest -Uri "http://localhost:11434/api/tags" -Method GET -TimeoutSec 2 2>$null
    if ($response.StatusCode -eq 200) {
        Write-Host "   ✅ Ollama در حال اجرا است" -ForegroundColor Green
        $ollamaRunning = $true
    }
} catch {
    Write-Host "   ❌ Ollama در حال اجرا نیست" -ForegroundColor Red
    Write-Host "   📝 لطفاً Ollama را اجرا کنید: ollama serve" -ForegroundColor Yellow
}

Write-Host ""

# راه‌اندازی Backend
Write-Host "2️⃣  راه‌اندازی Backend..." -ForegroundColor Yellow
$backendJob = Start-Job -ScriptBlock {
    Set-Location $using:PWD
    cd backend
    python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
}
Write-Host "   ✅ Backend شروع شد (Job ID: $($backendJob.Id))" -ForegroundColor Green
Write-Host "   🌐 URL: http://localhost:8000" -ForegroundColor Cyan

Start-Sleep -Seconds 3

Write-Host ""

# راه‌اندازی Frontend
Write-Host "3️⃣  راه‌اندازی Frontend..." -ForegroundColor Yellow
$frontendJob = Start-Job -ScriptBlock {
    Set-Location $using:PWD
    cd frontend
    npm run dev
}
Write-Host "   ✅ Frontend شروع شد (Job ID: $($frontendJob.Id))" -ForegroundColor Green
Write-Host "   🌐 URL: http://localhost:3000" -ForegroundColor Cyan

Write-Host ""
Write-Host "⏳ صبر کنید تا سرویس‌ها راه‌اندازی شوند..." -ForegroundColor Yellow
Start-Sleep -Seconds 10

Write-Host ""
Write-Host "================================" -ForegroundColor Cyan
Write-Host "✅ همه سرویس‌ها راه‌اندازی شدند!" -ForegroundColor Green
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "📌 سرویس‌های فعال:" -ForegroundColor Cyan
Write-Host "   🔹 Backend:  http://localhost:8000" -ForegroundColor White
Write-Host "   🔹 Frontend: http://localhost:3000" -ForegroundColor White
if ($ollamaRunning) {
    Write-Host "   🔹 Ollama:   http://localhost:11434" -ForegroundColor White
}
Write-Host ""
Write-Host "🧪 برای اجرای تست UI:" -ForegroundColor Yellow
Write-Host "   python tests/manual/test_ui_real_browser.py" -ForegroundColor White
Write-Host ""
Write-Host "⏹️  برای متوقف کردن سرویس‌ها:" -ForegroundColor Yellow
Write-Host "   Stop-Job $($backendJob.Id), $($frontendJob.Id)" -ForegroundColor White
Write-Host "   Remove-Job $($backendJob.Id), $($frontendJob.Id)" -ForegroundColor White
Write-Host ""
Write-Host "Press CTRL+C to stop all services" -ForegroundColor Red
Write-Host ""

# نگه داشتن اسکریپت تا کاربر CTRL+C بزند
try {
    while ($true) {
        Start-Sleep -Seconds 1
    }
} finally {
    Write-Host "`n🛑 متوقف کردن سرویس‌ها..." -ForegroundColor Red
    Stop-Job $backendJob, $frontendJob
    Remove-Job $backendJob, $frontendJob
    Write-Host "✅ تمام سرویس‌ها متوقف شدند" -ForegroundColor Green
}
