# 인터벌 앱: 빌드 + 시계에 바로 설치
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Fail($msg) { Write-Host ""; Write-Host "[실패] $msg" -ForegroundColor Red; exit 1 }
function Ok($msg)   { Write-Host "[OK] $msg" -ForegroundColor Green }

Write-Host "=== 인터벌 앱 빌드 & 설치 ===" -ForegroundColor Cyan

# 1) Connect IQ SDK 찾기
$ciq = Join-Path $env:APPDATA "Garmin\ConnectIQ"
$sdk = $null
$cfg = Join-Path $ciq "current-sdk.cfg"
if (Test-Path $cfg) {
    $p = (Get-Content $cfg -Raw).Trim()
    if ($p -and (Test-Path (Join-Path $p "bin\monkeybrains.jar"))) { $sdk = $p }
}
if (-not $sdk) {
    $cand = Get-ChildItem (Join-Path $ciq "Sdks") -Directory -ErrorAction SilentlyContinue |
            Where-Object { Test-Path (Join-Path $_.FullName "bin\monkeybrains.jar") } |
            Sort-Object Name -Descending | Select-Object -First 1
    if ($cand) { $sdk = $cand.FullName }
}
if (-not $sdk) { Fail "Connect IQ SDK를 못 찾았어요. (SDK Manager로 SDK 설치 필요)" }
Ok "SDK: $sdk"

if (-not (Test-Path (Join-Path $ciq "Devices\fr265"))) {
    Fail "SDK Manager에서 Forerunner 265 기기 파일이 안 받아져 있어요. SDK Manager > Devices 에서 Forerunner 265 다운로드 후 다시 실행하세요."
}

# 2) Java 찾기
$java = $null
$cmd = Get-Command java -ErrorAction SilentlyContinue
if ($cmd) { $java = $cmd.Source }
if (-not $java -and $env:JAVA_HOME -and (Test-Path "$env:JAVA_HOME\bin\java.exe")) { $java = "$env:JAVA_HOME\bin\java.exe" }
if (-not $java) {
    $dirs = @("$env:ProgramFiles\Eclipse Adoptium", "$env:ProgramFiles\Java", "$env:ProgramFiles\Microsoft",
              "$env:ProgramFiles\Zulu", "$env:ProgramFiles\Amazon Corretto", "${env:ProgramFiles(x86)}\Java")
    foreach ($d in $dirs) {
        if (Test-Path $d) {
            $f = Get-ChildItem $d -Recurse -Filter java.exe -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($f) { $java = $f.FullName; break }
        }
    }
}
if (-not $java) { Fail "Java를 못 찾았어요. https://adoptium.net 에서 JDK 설치 후 다시 실행하세요." }
Ok "Java: $java"

# 3) 빌드
New-Item -ItemType Directory -Force -Path "$root\bin" | Out-Null
$prg = "$root\bin\IntervalRun.prg"
if (Test-Path $prg) { Remove-Item $prg -Force }
Write-Host "빌드 중... (30초쯤 걸려요)"
& $java -Xms1g "-Dfile.encoding=UTF-8" "-Dapple.awt.UIElement=true" -jar "$sdk\bin\monkeybrains.jar" `
    -o $prg -f "$root\monkey.jungle" -y "$root\developer_key.der" -d fr265 -w
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $prg)) { Fail "빌드 에러. 위 빨간 메시지를 복사해서 Claude한테 보내주세요." }
Ok "빌드 완료: $prg"

# 4) 시계에 복사 (USB 연결 시)
$shell = New-Object -ComObject Shell.Application
$pc = $shell.NameSpace(17)
$dev = $pc.Items() | Where-Object { $_.Name -match "Forerunner|Garmin|FR ?265" } | Select-Object -First 1
if (-not $dev) {
    $desk = [Environment]::GetFolderPath("Desktop")
    Copy-Item $prg "$desk\IntervalRun.prg" -Force
    Write-Host ""
    Write-Host "시계가 연결 안 돼 있어서 바탕화면에 IntervalRun.prg 를 복사해뒀어요." -ForegroundColor Yellow
    Write-Host "시계를 USB로 연결하고 이 파일을 다시 실행하면 자동으로 설치돼요." -ForegroundColor Yellow
    exit 0
}
Ok "시계 발견: $($dev.Name)"

$storage = $dev.GetFolder.Items() | Select-Object -First 1
$garmin  = $storage.GetFolder.Items() | Where-Object { $_.Name -eq "GARMIN" } | Select-Object -First 1
if (-not $garmin) { Fail "시계 안에서 GARMIN 폴더를 못 찾았어요." }
$apps = $garmin.GetFolder.Items() | Where-Object { $_.Name -eq "Apps" } | Select-Object -First 1
if (-not $apps) { Fail "시계 안에서 GARMIN\Apps 폴더를 못 찾았어요." }

$appsFolder = $apps.GetFolder
$old = $appsFolder.Items() | Where-Object { $_.Name -like "IntervalRun*" }
foreach ($o in $old) { $o.InvokeVerb("delete") }
Start-Sleep -Seconds 2

$appsFolder.CopyHere($prg, 16)
$done = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    if ($appsFolder.Items() | Where-Object { $_.Name -like "IntervalRun*" }) { $done = $true; break }
}
if (-not $done) { Fail "시계에 복사가 안 됐어요. 시계 USB를 뽑았다 다시 꽂고 재실행해보세요." }

Write-Host ""
Ok "시계에 설치 완료! USB를 뽑으면 시계 앱 목록에 '인터벌'이 생겨요."
