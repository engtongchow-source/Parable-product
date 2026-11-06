<#
  打包 Windows 分发件：把一个可以直接解压安装的目录压成 zip。

  用法（在仓库根目录）：
    powershell -ExecutionPolicy Bypass -File tools\package.ps1
    powershell -ExecutionPolicy Bypass -File tools\package.ps1 -OutDir D:\parable-dist

  产物：
    <OutDir>\parable-dsh-workbench-<版本>.zip   解压后含 install.cmd 与 INSTALL.md
    <OutDir>\INSTALL.md                         与 docs/install.md 同源

  版本号取自 packages/dsh-workbench/package.json，INSTALL.md 取自 docs/install.md，
  避免压缩包里再出现一份过期的安装说明。
#>
param(
  [string]$OutDir = (Join-Path (Split-Path -Parent $PSScriptRoot) 'dist')
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$pkgDir = Join-Path $repo 'packages\dsh-workbench'
$manifest = Get-Content (Join-Path $pkgDir 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$version = $manifest.version

# 版本一致性：package.json 与服务端 lib/index.js 必须同号；
# 客户端若带 CLIENT_VERSION 常量也一并校验（有则查，无则跳过）。
$indexSource = Get-Content (Join-Path $pkgDir 'lib\index.js') -Raw -Encoding UTF8
$clientSource = Get-Content (Join-Path $pkgDir 'lib\client.js') -Raw -Encoding UTF8
$indexVersion = [regex]::Match($indexSource, "export const VERSION = '([^']+)'").Groups[1].Value
$clientVersion = [regex]::Match($clientSource, "const CLIENT_VERSION = '([^']+)'").Groups[1].Value
if ($indexVersion -ne $version -or ($clientVersion -and $clientVersion -ne $version)) {
  throw "版本不一致：package.json=$version，lib/index.js=$indexVersion，lib/client.js=$clientVersion。请先同步后再打包。"
}

$stage = Join-Path ([IO.Path]::GetTempPath()) ('parable-pack-' + [guid]::NewGuid().ToString('N'))
$root = Join-Path $stage 'parable-workbench'

try {
  New-Item -ItemType Directory -Force -Path $root | Out-Null

  foreach ($dir in @('lib', 'assets', 'prompts', 'jobs')) {
    Copy-Item -Recurse -Force (Join-Path $pkgDir $dir) (Join-Path $root $dir)
  }
  foreach ($file in @('package.json', 'cordis.patch.yml', 'CHANGELOG.md', 'README.md')) {
    Copy-Item -Force (Join-Path $pkgDir $file) (Join-Path $root $file)
  }
  Copy-Item -Force (Join-Path $pkgDir 'scripts\install.cmd') (Join-Path $root 'install.cmd')

  New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
  Copy-Item -Force (Join-Path $repo 'docs\install.md') (Join-Path $OutDir 'INSTALL.md')
  Copy-Item -Force (Join-Path $repo 'docs\install.md') (Join-Path $root 'INSTALL.md')

  $zip = Join-Path $OutDir "parable-dsh-workbench-$version.zip"
  if (Test-Path $zip) { Remove-Item -Force $zip }
  Compress-Archive -Path $root -DestinationPath $zip -CompressionLevel Optimal

  $size = [math]::Round((Get-Item $zip).Length / 1MB, 2)
  Write-Host "已生成 $zip（$size MB，版本 $version）"
  Write-Host "安装说明：$(Join-Path $OutDir 'INSTALL.md')"
}
finally {
  Remove-Item -Recurse -Force $stage -ErrorAction SilentlyContinue
}
