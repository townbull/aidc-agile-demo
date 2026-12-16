# SMARTCONTROL 演示系统 · Windows 安装与启动脚本
# 由「Windows-安装并启动开发版.bat」「Windows-打开命令行.bat」调用：
#   dev    第一次会下载 Node.js 并安装依赖，然后启动开发版
#   shell  打开一个配好 Node.js 的命令行，位置在 source
param([string]$Mode = 'dev')

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { $Host.UI.RawUI.WindowTitle = 'SMARTCONTROL 演示系统' } catch {}

$Root = Split-Path -Parent $PSScriptRoot
$NodeVersion = 'v22.24.0'
$NodeDir = Join-Path $Root 'runtime\node'

function Say([string]$Text) { Write-Host ''; Write-Host "== $Text" -ForegroundColor Cyan }
function Fail([string]$Text) { Write-Host ''; Write-Host "出错了：$Text" -ForegroundColor Red; exit 1 }

if (-not (Test-Path (Join-Path $Root 'source\package.json'))) { Fail '没找到 source 文件夹。请先把压缩包完整解压，再双击运行。' }

$Cpu = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
switch ($Cpu) {
  'AMD64' { $Arch = 'x64';   $Sha256 = '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366' }
  'ARM64' { $Arch = 'arm64'; $Sha256 = '05f458a6f16a9f035b1ee8e007416892b081fc3e3ce89f8f60feba99a8efae61' }
  default { Fail "不支持这台电脑的处理器：$Cpu" }
}

if (-not (Test-Path (Join-Path $NodeDir 'node.exe'))) {
  Say '第一次运行：下载 Node.js 22（约 34 MB，只放在本文件夹里，不装进系统），请稍候……'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $File = "node-$NodeVersion-win-$Arch.zip"
  $Tmp = Join-Path $Root 'runtime\.download'
  if (Test-Path $Tmp) { Remove-Item $Tmp -Recurse -Force }
  New-Item -ItemType Directory -Force $Tmp | Out-Null
  $Zip = Join-Path $Tmp $File
  $ok = $false
  foreach ($Url in @("https://registry.npmmirror.com/-/binary/node/$NodeVersion/$File", "https://nodejs.org/dist/$NodeVersion/$File")) {
    try { Invoke-WebRequest -Uri $Url -OutFile $Zip -UseBasicParsing; $ok = $true; break }
    catch { Write-Host "从 $Url 下载失败，换一个地址重试……" }
  }
  if (-not $ok) { Fail 'Node.js 下载失败，请检查网络后再试一次。' }
  if ((Get-FileHash $Zip -Algorithm SHA256).Hash.ToLower() -ne $Sha256) { Fail 'Node.js 安装包校验不通过，请再试一次。' }
  Say '解压 Node.js'
  $Tar = Join-Path $env:SystemRoot 'System32\tar.exe'
  if (Test-Path $Tar) {
    & $Tar -xf $Zip -C $Tmp
    if ($LASTEXITCODE) { Fail 'Node.js 解压失败，请再试一次。' }
  } else {
    Expand-Archive -Path $Zip -DestinationPath $Tmp -Force
  }
  if (Test-Path $NodeDir) { Remove-Item $NodeDir -Recurse -Force }
  Move-Item (Join-Path $Tmp "node-$NodeVersion-win-$Arch") $NodeDir
  Remove-Item $Tmp -Recurse -Force
  Write-Host ('Node.js ' + (& (Join-Path $NodeDir 'node.exe') -v) + ' 已就绪')
}

$env:Path = "$NodeDir;$env:Path"
Set-Location (Join-Path $Root 'source')
$Npm = Join-Path $NodeDir 'npm.cmd'

if (-not (Test-Path 'node_modules\vite\package.json')) {
  Say '安装依赖（约 1 分钟）'
  & $Npm install --no-audit --no-fund
  if ($LASTEXITCODE) { Fail '依赖安装失败，请检查网络后再试一次。' }
}

if ($Mode -eq 'shell') {
  Say ('已进入源码文件夹 source，Node.js ' + (& (Join-Path $NodeDir 'node.exe') -v) + ' 已就绪')
  Write-Host '常用命令：'
  Write-Host '  npm run dev      启动开发版，浏览器自动打开'
  Write-Host '  npm run build    重新打包，生成 source\dist\index.html'
  Write-Host ''
  & cmd.exe /k
  exit 0
}

Say '启动开发版：几秒后浏览器会自动打开 http://localhost:5173'
Write-Host '用完直接关掉这个窗口即可。'
& $Npm run dev
exit $LASTEXITCODE
