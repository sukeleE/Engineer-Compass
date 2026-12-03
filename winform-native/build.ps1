$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$framework = Join-Path ${env:ProgramFiles(x86)} 'Reference Assemblies\Microsoft\Framework\.NETFramework\v4.8'
$outDir = Join-Path $root 'bin'
$exe = Join-Path $outDir 'EngineerCompass.Native.exe'
$icon = Join-Path $root 'assets\app.ico'
$manifest = Join-Path $root 'app.manifest'

if (-not (Test-Path $csc)) { throw "未找到 C# 编译器：$csc" }
if (-not (Test-Path $framework)) { throw "未找到 .NET Framework 4.8 参考程序集：$framework" }

$resolvedRoot = [IO.Path]::GetFullPath($root).TrimEnd('\')
$resolvedOut = [IO.Path]::GetFullPath($outDir)
if (Test-Path $outDir) {
  if (-not $resolvedOut.StartsWith($resolvedRoot + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw "拒绝清理非项目目录：$resolvedOut"
  }
  Remove-Item -LiteralPath $outDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $outDir, (Join-Path $outDir 'assets'), (Join-Path $outDir 'third-party') | Out-Null
Copy-Item -Path (Join-Path $root 'assets\*.*') -Destination (Join-Path $outDir 'assets') -Force
Copy-Item -Path (Join-Path $root 'libs\*.dll') -Destination $outDir -Force
Copy-Item -Path (Join-Path $root 'third-party\*.*') -Destination (Join-Path $outDir 'third-party') -Force
Copy-Item -LiteralPath (Join-Path $root 'README.md') -Destination $outDir -Force

$references = @(
  '/reference:System.Net.Http.dll',
  '/reference:System.Web.Extensions.dll',
  '/reference:libs\ReaLTaiizor.dll'
)

$sources = Get-ChildItem (Join-Path $root 'src') -Recurse -Filter '*.cs' | ForEach-Object { $_.FullName }

& $csc /nologo /target:winexe /platform:anycpu /langversion:5 /optimize+ /win32icon:$icon /win32manifest:$manifest /out:$exe $references $sources
if ($LASTEXITCODE -ne 0) { throw "编译失败，退出码 $LASTEXITCODE" }

$zip = Join-Path $root 'EngineerCompass-Native-Windows-x64.zip'
if (Test-Path $zip) {
  Remove-Item -LiteralPath $zip -Force
}
Compress-Archive -Path (Join-Path $outDir '*') -DestinationPath $zip -CompressionLevel Optimal

Write-Host "构建完成：$exe"
Write-Host "发布压缩包：$zip"
