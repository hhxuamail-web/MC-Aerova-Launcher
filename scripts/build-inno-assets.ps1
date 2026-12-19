$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Drawing
$package = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$versionText = "v$([string]$package.version)"

function New-RoundedPath([float]$x, [float]$y, [float]$width, [float]$height, [float]$radius) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $diameter = $radius * 2
  $path.AddArc($x, $y, $diameter, $diameter, 180, 90)
  $path.AddArc($x + $width - $diameter, $y, $diameter, $diameter, 270, 90)
  $path.AddArc($x + $width - $diameter, $y + $height - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc($x, $y + $height - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  return $path
}

$icon = [System.Drawing.Image]::FromFile((Join-Path $root 'build\icon.png'))

$wizard = New-Object System.Drawing.Bitmap 164, 314, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g = [System.Drawing.Graphics]::FromImage($wizard)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

$background = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  (New-Object System.Drawing.Point 0, 0),
  (New-Object System.Drawing.Point 164, 314),
  ([System.Drawing.Color]::FromArgb(39, 35, 76)),
  ([System.Drawing.Color]::FromArgb(24, 22, 49))
)
$g.FillRectangle($background, 0, 0, 164, 314)
for ($i = 7; $i -ge 1; $i--) {
  $alpha = 5 + ($i * 2)
  $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($alpha, 121, 207, 193))
  $size = 90 + ($i * 24)
  $g.FillEllipse($brush, 82 - ($size / 2), 92 - ($size / 2), $size, $size)
  $brush.Dispose()
}
$gridPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(16, 121, 207, 193)), 1
for ($x = -80; $x -lt 220; $x += 18) {
  $g.DrawLine($gridPen, $x, 220, $x + 130, 314)
}
for ($y = 210; $y -lt 320; $y += 18) {
  $g.DrawLine($gridPen, 0, $y, 164, $y)
}
$g.DrawImage($icon, 50, 26, 64, 64)

$display = New-Object System.Drawing.Font 'Microsoft YaHei', 13.5, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Point)
$label = New-Object System.Drawing.Font 'Times New Roman', 8.5, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Point)
$small = New-Object System.Drawing.Font 'Microsoft YaHei', 8, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Point)
$taglineFont = New-Object System.Drawing.Font 'Microsoft YaHei', 8.5, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Point)
$versionFont = New-Object System.Drawing.Font 'Times New Roman', 7.5, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Point)
$white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(247, 243, 234))
$muted = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(173, 184, 198))
$accent = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(121, 207, 193))
$center = New-Object System.Drawing.StringFormat
$center.Alignment = [System.Drawing.StringAlignment]::Center

$g.DrawString('风满启动器', $display, $white, (New-Object System.Drawing.RectangleF 0, 98, 164, 28), $center)
$g.DrawString('A E R O V A', $label, $accent, (New-Object System.Drawing.RectangleF 0, 127, 164, 18), $center)
$versionPath = New-RoundedPath 34 151 96 23 11
$versionBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(121, 207, 193))
$g.FillPath($versionBrush, $versionPath)
$g.DrawString($versionText, $versionFont, ([System.Drawing.Brushes]::White), (New-Object System.Drawing.RectangleF 34, 154, 96, 18), $center)
$g.DrawString('山有风，时小满', $taglineFont, $white, (New-Object System.Drawing.RectangleF 0, 181, 164, 19), $center)
$g.DrawString('实例 · 下载 · 内容 · 服务器', $small, $muted, (New-Object System.Drawing.RectangleF 0, 224, 164, 17), $center)
$g.DrawString('Windows x64', $label, $muted, (New-Object System.Drawing.RectangleF 0, 282, 164, 17), $center)

$versionPath.Dispose()
$versionBrush.Dispose()
$gridPen.Dispose()
$background.Dispose()
$display.Dispose()
$label.Dispose()
$small.Dispose()
$taglineFont.Dispose()
$versionFont.Dispose()
$white.Dispose()
$muted.Dispose()
$accent.Dispose()
$center.Dispose()
$g.Dispose()
$wizard.Save((Join-Path $root 'build\aether-wizard.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
$wizard.Dispose()

$smallWizard = New-Object System.Drawing.Bitmap 55, 55, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$sg = [System.Drawing.Graphics]::FromImage($smallWizard)
$sg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$sg.Clear([System.Drawing.Color]::FromArgb(39, 35, 76))
$sg.DrawImage($icon, 7, 7, 41, 41)
$sg.Dispose()
$smallWizard.Save((Join-Path $root 'build\aether-wizard-small.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
$smallWizard.Dispose()
$icon.Dispose()

Write-Output 'Built Inno Setup wizard assets.'
