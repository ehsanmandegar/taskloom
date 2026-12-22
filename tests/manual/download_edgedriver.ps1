$edgeVersion = "158.0.4370.61"
$url = "https://msedgedriver.azureedge.net/$edgeVersion/edgedriver_win64.zip"
$outputPath = "C:\edgedriver.zip"
$extractPath = "C:\edgedriver"

Write-Host "Downloading Edge WebDriver version $edgeVersion..."

Invoke-WebRequest -Uri $url -OutFile $outputPath -UseBasicParsing

Write-Host "Extracting..."
if (Test-Path $extractPath) {
    Remove-Item $extractPath -Recurse -Force
}
Expand-Archive -Path $outputPath -DestinationPath $extractPath -Force

$driver = Get-ChildItem -Path $extractPath -Filter "msedgedriver.exe" -Recurse | Select-Object -First 1
if ($driver) {
    Write-Host "Edge WebDriver extracted to: $($driver.FullName)"
    if ($driver.Directory.FullName -ne $extractPath) {
        Copy-Item $driver.FullName -Destination "$extractPath\msedgedriver.exe" -Force
        Write-Host "Copied to: $extractPath\msedgedriver.exe"
    }
}

Remove-Item $outputPath -Force
Write-Host "Done!"
