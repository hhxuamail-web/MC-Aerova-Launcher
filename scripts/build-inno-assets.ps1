$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Drawing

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
  ([System.Drawing.Color]::FromArgb(9, 17, 19)),
  ([System.Drawing.Color]::FromArgb(17, 28, 31))
)
$g.FillRectangle($background, 0, 0, 164, 314)
for ($i = 7; $i -ge 1; $i--) {
  $alpha = 5 + ($i * 2)
  $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($alpha, 185, 244, 91))
  $size = 90 + ($i * 24)
  $g.FillEllipse($brush, 82 - ($size / 2), 92 - ($size / 2), $size, $size)
  $brush.Dispose()
}
$gridPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(18, 185, 244, 91)), 1
for ($x = -80; $x -lt 220; $x += 18) {
  $g.DrawLine($gridPen, $x, 220, $x + 130, 314)
}
for ($y = 210; $y -lt 320; $y += 18) {
  $g.DrawLine($gridPen, 0, $y, 164, $y)
}
$g.DrawImage($icon, 50, 26, 64, 64)

$display = New-Object System.Drawing.Font 'Times New Roman', 18, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Point)
$label = New-Object System.Drawing.Font 'Times New Roman', 8, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Point)
$small = New-Object System.Drawing.Font 'Times New Roman', 7.2, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Point)
$versionFont = New-Object System.Drawing.Font 'Times New Roman', 8.5, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Point)
$white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(238, 247, 241))
$muted = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(145, 164, 155))
$accent = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(185, 244, 91))
$center = New-Object System.Drawing.StringFormat
$center.Alignment = [System.Drawing.StringAlignment]::Center

$g.DrawString('AETHER', $display, $white, (New-Object System.Drawing.RectangleF 0, 103, 164, 26), $center)
$g.DrawString('LAUNCHER', $label, $muted, (New-Object System.Drawing.RectangleF 0, 130, 164, 16), $center)
$versionPath = New-RoundedPath 51 158 62 22 10
$versionBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(185, 244, 91))
$g.FillPath($versionBrush, $versionPath)
$g.DrawString('1.0.0', $versionFont, ([System.Drawing.Brushes]::Black), (New-Object System.Drawing.RectangleF 51, 160, 62, 18), $center)
$g.DrawString('OFFICIAL RELEASE', $label, $accent, (New-Object System.Drawing.RectangleF 0, 185, 164, 18), $center)
$g.DrawString('VERIFIED DOWNLOADS', $small, $muted, (New-Object System.Drawing.RectangleF 8, 230, 148, 15), $center)
$g.DrawString('INSTANCE SAFETY', $small, $muted, (New-Object System.Drawing.RectangleF 8, 248, 148, 15), $center)
$g.DrawString('CONTENT + SERVERS', $small, $muted, (New-Object System.Drawing.RectangleF 8, 266, 148, 15), $center)
$g.DrawString('WINDOWS X64', $label, $muted, (New-Object System.Drawing.RectangleF 0, 286, 164, 15), $center)

$versionPath.Dispose()
$versionBrush.Dispose()
$gridPen.Dispose()
$background.Dispose()
$display.Dispose()
$label.Dispose()
$small.Dispose()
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
$sg.Clear([System.Drawing.Color]::FromArgb(10, 17, 19))
$sg.DrawImage($icon, 7, 7, 41, 41)
$sg.Dispose()
$smallWizard.Save((Join-Path $root 'build\aether-wizard-small.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
$smallWizard.Dispose()
$icon.Dispose()

Write-Output 'Built Inno Setup wizard assets.'
