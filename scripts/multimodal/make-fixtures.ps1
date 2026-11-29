# Власні файли еталонного набору кроку 05 (Лабораторна 4). Усі вигадані автором, без персональних даних.
# Запуск (Windows PowerShell 5.1, System.Drawing з .NET Framework):
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/multimodal/make-fixtures.ps1
# PDF генерує окремий скрипт без залежностей: npx tsx scripts/multimodal/make-pdf.ts
param([string]$Out = "docs/lab4/fixtures")
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force -Path $Out | Out-Null

function New-Page([int]$w, [int]$h, [string[]]$lines, [float]$size, [string]$path, $format) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::White)
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
  $font = New-Object System.Drawing.Font 'Arial', $size
  $y = [float]($size * 0.8)
  foreach ($l in $lines) { $g.DrawString($l, $font, [System.Drawing.Brushes]::Black, [float]($size * 0.8), $y); $y += $size * 1.8 }
  $g.Dispose()
  $bmp.Save((Join-Path (Resolve-Path $Out) $path), $format)
  $bmp.Dispose()
}

$contract = @('ДОГОВІР № 2026-11/07', 'Дата: 29.11.2026', 'Предмет: навчальна лабораторна робота', 'Сторони: Виконавець і Замовник (вигадані)', 'Сума: 0 грн')
New-Page 800 600 $contract 22 'page-clear.png' ([System.Drawing.Imaging.ImageFormat]::Png)
New-Page 320 200 @('КОД: K7Q2', 'лабораторна 4') 20 'tiny-320x200.png' ([System.Drawing.Imaging.ImageFormat]::Png)
New-Page 1600 1200 @('ЗВІТ ЛАБОРАТОРНОЇ 4', '', 'Розділ 1. Мультимодальний вхід', 'Розділ 2. Мовлення') 40 'big-1600x1200.png' ([System.Drawing.Imaging.ImageFormat]::Png)
New-Page 400 300 @('TIFF-тест') 24 'photo.tiff' ([System.Drawing.Imaging.ImageFormat]::Tiff)

# Нечитабельний скан: той самий договір, відмальований крихітним шрифтом, розтягнутий і зашумлений, JPEG низької якості.
$small = New-Object System.Drawing.Bitmap 100, 75
$g = [System.Drawing.Graphics]::FromImage($small)
$g.Clear([System.Drawing.Color]::FromArgb(235, 230, 220))
$tiny = New-Object System.Drawing.Font 'Arial', 3
$y = 2.0
foreach ($l in $contract) { $g.DrawString($l, $tiny, [System.Drawing.Brushes]::DimGray, 2.0, [float]$y); $y += 6 }
$g.Dispose()
$big = New-Object System.Drawing.Bitmap 800, 600
$g = [System.Drawing.Graphics]::FromImage($big)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
$g.RotateTransform(-4)
$g.DrawImage($small, 0, 20, 820, 615)
$g.Dispose()
$rand = New-Object System.Random 42
for ($i = 0; $i -lt 60000; $i++) { $x = $rand.Next(800); $yy = $rand.Next(600); $v = $rand.Next(120, 255); $big.SetPixel($x, $yy, [System.Drawing.Color]::FromArgb($v, $v, $v)) }
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 15L
$big.Save((Join-Path (Resolve-Path $Out) 'scan-blurred.jpg'), $codec, $params)
$big.Dispose(); $small.Dispose()

Get-ChildItem $Out | Select-Object Name, Length | Format-Table -AutoSize | Out-String
