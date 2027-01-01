$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$package = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$version = [string]$package.version
$compilerCandidates = @(
  'C:\Program Files (x86)\Inno Setup 6\ISCC.exe',
  'C:\Program Files\Inno Setup 6\ISCC.exe',
  (Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe')
)
$compiler = $compilerCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $compiler) {
  throw 'Inno Setup 6 compiler ISCC.exe was not found'
}
$iss = Join-Path $root 'build\installer.iss'
$payload = Join-Path $root 'dist\win-unpacked'
if (-not (Test-Path -LiteralPath (Join-Path $payload 'Fengman-Aerova.exe'))) {
  throw "Packaged application not found: $payload\Fengman-Aerova.exe"
}
if (-not (Test-Path -LiteralPath (Join-Path $root 'build\aether-wizard.bmp'))) {
  throw 'Inno Setup wizard assets are missing'
}
if (-not (Test-Path -LiteralPath (Join-Path $root 'build\languages\ChineseSimplified.isl'))) {
  throw 'Simplified Chinese Inno Setup language file is missing'
}

& $compiler "/DProjectRoot=$root" "/DMyAppVersion=$version" $iss
if ($LASTEXITCODE -ne 0) {
  throw "Inno Setup compilation failed with exit code $LASTEXITCODE"
}

$output = Join-Path $root "dist\Fengman-Aerova-$version-setup.exe"
if (-not (Test-Path -LiteralPath $output)) {
  throw "Inno Setup completed without producing expected output: $output"
}
$file = Get-Item -LiteralPath $output
$sha256 = [System.Security.Cryptography.SHA256]::Create()
$stream = [System.IO.File]::OpenRead($file.FullName)
try {
  $hashBytes = $sha256.ComputeHash($stream)
}
finally {
  $stream.Dispose()
  $sha256.Dispose()
}
$hash = -join ($hashBytes | ForEach-Object { $_.ToString('X2') })
Write-Output ([pscustomobject]@{
  Compiler = $compiler
  Version = $version
  Output = $file.FullName
  Bytes = $file.Length
  SHA256 = $hash
} | Format-List | Out-String)
