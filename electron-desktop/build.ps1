$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$distRoot = Join-Path $root 'dist'
$appDir = Join-Path $distRoot 'EngineerCompass-Desktop'
$runtimeDir = Join-Path $appDir 'runtime'
$resolvedRoot = [IO.Path]::GetFullPath($root).TrimEnd('\')
$resolvedDist = [IO.Path]::GetFullPath($distRoot)
if (-not $resolvedDist.StartsWith($resolvedRoot + '\', [StringComparison]::OrdinalIgnoreCase)) {
  throw "构建目录超出项目范围：$resolvedDist"
}

Push-Location $root
try {
  $package = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
  $requiredElectron = [string]$package.devDependencies.electron
  $electronPackageJson = Join-Path $root 'node_modules\electron\package.json'
  $installedElectron = ''
  if (Test-Path $electronPackageJson) {
    $installedElectron = [string]((Get-Content $electronPackageJson -Raw | ConvertFrom-Json).version)
  }

  if ($installedElectron -ne $requiredElectron) {
    if (-not $env:ELECTRON_MIRROR) {
      $env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
    }
    $npm = (Get-Command npm.cmd -ErrorAction Stop).Source
    & $npm install
    if ($LASTEXITCODE -ne 0) { throw "Electron 依赖安装失败，退出码 $LASTEXITCODE" }
  }
  if (-not (Test-Path (Join-Path $root 'node_modules\electron\dist\electron.exe'))) {
    if (-not $env:ELECTRON_MIRROR) {
      $env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
    }
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    & $node .\node_modules\electron\install.js
    if ($LASTEXITCODE -ne 0) { throw "Electron 运行内核下载失败，退出码 $LASTEXITCODE" }
  }
  $installedRuntimeVersion = Get-Content (Join-Path $root 'node_modules\electron\dist\version') -Raw -ErrorAction SilentlyContinue
  if (([string]$installedRuntimeVersion).Trim() -ne $requiredElectron) {
    throw "Electron 运行内核版本不匹配：需要 $requiredElectron，实际 $installedRuntimeVersion"
  }

  if (Test-Path $distRoot) {
    $fullDist = [IO.Path]::GetFullPath($distRoot)
    if (-not $fullDist.StartsWith($resolvedRoot + '\', [StringComparison]::OrdinalIgnoreCase)) {
      throw "拒绝清理非项目目录：$fullDist"
    }
    Remove-Item -LiteralPath $distRoot -Recurse -Force
  }
  New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null

  Copy-Item -Path (Join-Path $root 'node_modules\electron\dist\*') -Destination $runtimeDir -Recurse -Force
  Rename-Item -LiteralPath (Join-Path $runtimeDir 'electron.exe') -NewName 'EngineerCompass.Runtime.exe'

  $resourcesDir = Join-Path $runtimeDir 'resources'
  $appResourceDir = Join-Path $resourcesDir 'app'
  New-Item -ItemType Directory -Path $appResourceDir -Force | Out-Null
  Copy-Item -LiteralPath (Join-Path $root 'package.json') -Destination $appResourceDir -Force
  Copy-Item -LiteralPath (Join-Path $root 'src') -Destination $appResourceDir -Recurse -Force
  Copy-Item -LiteralPath (Join-Path $root 'assets') -Destination $appResourceDir -Recurse -Force
  Copy-Item -LiteralPath (Join-Path $root 'README.md') -Destination $appDir -Force

  $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  $launcher = Join-Path $root 'launcher\Launcher.cs'
  $launcherExe = Join-Path $appDir 'EngineerCompass.Desktop.exe'
  $icon = Join-Path $root 'assets\app.ico'
  & $csc /nologo /target:winexe /platform:anycpu /optimize+ /win32icon:$icon /out:$launcherExe $launcher
  if ($LASTEXITCODE -ne 0) { throw "启动器编译失败，退出码 $LASTEXITCODE" }

  $zip = Join-Path $root 'EngineerCompass-Desktop-Windows-x64-v1.zip'
  if (Test-Path $zip) {
    Remove-Item -LiteralPath $zip -Force
  }
  Compress-Archive -Path (Join-Path $appDir '*') -DestinationPath $zip -CompressionLevel Optimal

  Write-Host "构建完成：$launcherExe"
  Write-Host "发布压缩包：$zip"
}
finally {
  Pop-Location
}
