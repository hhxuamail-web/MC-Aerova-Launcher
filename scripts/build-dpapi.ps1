$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'build\AetherDpapi.cs'
$output = Join-Path $root 'build\AetherDpapi.exe'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
  $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
if (-not (Test-Path -LiteralPath $compiler)) {
  throw '.NET Framework C# compiler not found'
}
if (-not (Test-Path -LiteralPath $source)) {
  throw "DPAPI helper source not found: $source"
}
& $compiler /nologo /target:exe /optimize+ /platform:anycpu /out:$output $source
if ($LASTEXITCODE -ne 0) { throw "DPAPI helper compilation failed with exit code $LASTEXITCODE" }
Write-Output "Built $output"