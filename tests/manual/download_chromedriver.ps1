# اسکریپت دانلود ChromeDriver

Write-Host "================================" -ForegroundColor Cyan
Write-Host "📥 دانلود ChromeDriver" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# بررسی نسخه Chrome
Write-Host "🔍 بررسی نسخه Chrome..." -ForegroundColor Yellow

$chromePath = "C:\Program Files\Google\Chrome\Application\chrome.exe"
if (-not (Test-Path $chromePath)) {
    $chromePath = "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
}

if (Test-Path $chromePath) {
    $chromeVersion = (Get-Item $chromePath).VersionInfo.FileVersion
    Write-Host "✅ Chrome نسخه: $chromeVersion" -ForegroundColor Green
    
    # استخراج major version
    $majorVersion = $chromeVersion.Split('.')[0]
    Write-Host "   Major Version: $majorVersion" -ForegroundColor Cyan
} else {
    Write-Host "❌ Chrome پیدا نشد!" -ForegroundColor Red
    Write-Host "   لطفاً Chrome را نصب کنید" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "📋 راه‌های دانلود ChromeDriver:" -ForegroundColor Yellow
Write-Host ""
Write-Host "روش 1: دانلود دستی (پیشنهادی)" -ForegroundColor Cyan
Write-Host "   1. برو به: https://googlechromelabs.github.io/chrome-for-testing/" -ForegroundColor White
Write-Host "   2. ChromeDriver برای نسخه $majorVersion را دانلود کن" -ForegroundColor White
Write-Host "   3. فایل ZIP را extract کن" -ForegroundColor White
Write-Host "   4. chromedriver.exe را در یکی از این مسیرها کپی کن:" -ForegroundColor White
Write-Host "      - C:\chromedriver.exe" -ForegroundColor Gray
Write-Host "      - $PWD\chromedriver.exe" -ForegroundColor Gray
Write-Host ""

Write-Host "روش 2: استفاده از Selenium Manager (جدید)" -ForegroundColor Cyan
Write-Host "   کد زیر را در Python اجرا کن:" -ForegroundColor White
Write-Host ""
Write-Host "   from selenium import webdriver" -ForegroundColor Gray
Write-Host "   driver = webdriver.Chrome()  # خودکار ChromeDriver را دانلود می‌کند" -ForegroundColor Gray
Write-Host ""

Write-Host "روش 3: دانلود با curl (اگر URL دقیق دارید)" -ForegroundColor Cyan
Write-Host "   مثال:" -ForegroundColor White
Write-Host "   curl -o chromedriver.zip URL_TO_CHROMEDRIVER" -ForegroundColor Gray
Write-Host "   Expand-Archive chromedriver.zip -DestinationPath ." -ForegroundColor Gray
Write-Host ""

Write-Host "================================" -ForegroundColor Cyan
Write-Host "💡 توصیه: از روش 1 استفاده کنید" -ForegroundColor Green
Write-Host "================================" -ForegroundColor Cyan
