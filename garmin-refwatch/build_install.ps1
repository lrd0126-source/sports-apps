$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
New-Item -ItemType Directory -Force -Path (Join-Path $root 'bin') | Out-Null
try { Start-Transcript -Path (Join-Path $root 'bin\run_log.txt') -Force | Out-Null } catch {}
trap {
    Write-Host ""
    Write-Host "[오류] $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "위치: $($_.InvocationInfo.PositionMessage)"
    Write-Host "bin\run_log.txt 를 Claude에게 보내주세요."
    try { Stop-Transcript | Out-Null } catch {}
    Read-Host "엔터를 누르면 닫힙니다"
    exit 1
}
function Fail($msg, $url) {
    Write-Host ""
    Write-Host "[멈춤] $msg" -ForegroundColor Red
    if ($url) { Start-Process $url }
    Read-Host "엔터를 누르면 닫힙니다"
    exit 1
}

Write-Host "== RefWatch 빌드 및 워치 설치 ==" -ForegroundColor Cyan

# 1) Connect IQ SDK 찾기
$sdkRoot = Join-Path $env:APPDATA 'Garmin\ConnectIQ\Sdks'
$sdk = Get-ChildItem $sdkRoot -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
if (-not $sdk) {
    Fail "가민 SDK가 없습니다. 열리는 페이지에서 SDK Manager를 설치하고 로그인한 뒤, 'SDK' 탭에서 최신 SDK를, 'Devices' 탭에서 Forerunner 265를 다운로드하세요. 그 다음 이 파일을 다시 실행하세요." 'https://developer.garmin.com/connect-iq/sdk/'
}
$monkeyc = Join-Path $sdk.FullName 'bin\monkeyc.bat'
Write-Host "SDK: $($sdk.Name)"

# 2) Forerunner 265 기기 파일
$devDir = Join-Path $env:APPDATA 'Garmin\ConnectIQ\Devices\fr265'
if (-not (Test-Path $devDir)) {
    Fail "SDK Manager의 'Devices' 탭에서 Forerunner 265를 다운로드한 뒤 다시 실행하세요." $null
}

# 3) Java
if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
    Fail "Java가 필요합니다. 열리는 페이지에서 Temurin(JDK 17 이상)을 설치한 뒤 다시 실행하세요." 'https://adoptium.net/'
}

# 4) 빌드
$out = Join-Path $root 'bin'
$prg = Join-Path $out 'RefWatch.prg'
if (Test-Path $prg) { Remove-Item $prg }
Write-Host "빌드 중..."
$log = Join-Path $out 'build_log.txt'
$jungle = Join-Path $root 'monkey.jungle'
$key = Join-Path $root 'developer_key.der'
$ErrorActionPreference = 'Continue'
cmd /c "`"$monkeyc`" -f `"$jungle`" -d fr265 -o `"$prg`" -y `"$key`" -w > `"$log`" 2>&1"
$ErrorActionPreference = 'Stop'
Get-Content $log | Write-Host
if (-not (Test-Path $prg)) {
    Fail "빌드에 실패했습니다. bin\build_log.txt 내용을 Claude에게 붙여주세요." $null
}
Write-Host "빌드 성공: $prg" -ForegroundColor Green

# 4-1) 워치에 넣기 전에 PC 시뮬레이터에서 먼저 실행
$sim = Join-Path $sdk.FullName 'bin\connectiq.bat'
$monkeydo = Join-Path $sdk.FullName 'bin\monkeydo.bat'
$simLog = Join-Path $out 'simulator_log.txt'
Write-Host ""
Write-Host "PC 시뮬레이터에서 먼저 실행합니다 (워치에는 아직 안 넣음)..." -ForegroundColor Cyan
Start-Process -FilePath $sim -WindowStyle Minimized
Start-Sleep -Seconds 8
Start-Process -FilePath 'cmd.exe' -ArgumentList "/c `"`"$monkeydo`" `"$prg`" fr265 > `"$simLog`" 2>&1`"" -WindowStyle Hidden
Start-Sleep -Seconds 10
Write-Host ""
Write-Host "시뮬레이터 창에 시계 화면(점수, 00:00)이 보이나요?" -ForegroundColor Yellow
Write-Host "  - 시뮬레이터에서 START = 엔터키, UP/DOWN = 방향키, BACK = Esc 로 눌러볼 수 있어요."
$ans = Read-Host "정상으로 보이면 Y (워치에 설치) / 이상하면 N (설치 안 함)"
if ($ans -notmatch '^[Yy]') {
    Fail "워치에 설치하지 않았습니다. bin\simulator_log.txt 와 시뮬레이터 화면 캡처를 Claude에게 보내주세요." $null
}

# 5) 워치로 복사 (USB 연결된 Forerunner 의 GARMIN\Apps)
$shell = New-Object -ComObject Shell.Application
$pc = $shell.NameSpace(17)
$watch = $pc.Items() | Where-Object { $_.Name -match 'Forerunner|Garmin|fr265' } | Select-Object -First 1
if (-not $watch) {
    Fail "워치가 보이지 않습니다. 케이블을 다시 꽂고 '내 PC'에 Forerunner 265가 보이는지 확인한 뒤 다시 실행하세요. (RefWatch.prg 는 bin 폴더에 만들어져 있어요)" $null
}
$garmin = $null
foreach ($top in $watch.GetFolder.Items()) {
    if ($top.Name -eq 'GARMIN') { $garmin = $top; break }
    if ($top.IsFolder) {
        foreach ($sub in $top.GetFolder.Items()) { if ($sub.Name -eq 'GARMIN') { $garmin = $sub; break } }
    }
    if ($garmin) { break }
}
if (-not $garmin) { Fail "워치 안에서 GARMIN 폴더를 찾지 못했습니다." $null }
$apps = $garmin.GetFolder.Items() | Where-Object { $_.Name -ieq 'Apps' } | Select-Object -First 1
if (-not $apps) { Fail "GARMIN 안에서 Apps 폴더를 찾지 못했습니다." $null }
$newSize = (Get-Item $prg).Length
$old = $apps.GetFolder.Items() | Where-Object { $_.Name -like 'RefWatch*' } | Select-Object -First 1
if ($old) {
    Write-Host ""
    Write-Host "워치에 예전 RefWatch 가 있어서 '파일 복사' 창이 뜰 수 있어요." -ForegroundColor Yellow
    Write-Host "  → 창이 뜨면 맨 위 '복사하는 파일로 대상 파일 덮어쓰기' 를 눌러 주세요." -ForegroundColor Yellow
    Write-Host "    (워치 연결 방식(MTP) 때문에 윈도우가 이 확인 창을 꼭 띄웁니다)" -ForegroundColor DarkGray
}
Write-Host "워치로 복사 중..."
$apps.GetFolder.CopyHere($prg, 16)
# 복사는 뒤에서 진행되므로, 워치 안 파일 크기가 새 파일과 같아질 때까지 기다림 (최대 2분)
$done = $false
for ($i = 0; $i -lt 120; $i++) {
    Start-Sleep -Seconds 1
    $f = $apps.GetFolder.Items() | Where-Object { $_.Name -like 'RefWatch*' } | Select-Object -First 1
    if ($f) {
        $sz = $f.ExtendedProperty("Size")
        if ($sz -ne $null -and [int64]$sz -eq $newSize) { $done = $true; break }
    }
}
if ($done) {
    Write-Host ""
    Write-Host "완료! 새 버전이 워치에 들어갔습니다. 케이블을 뽑으면 RefWatch 가 바뀌어 있어요." -ForegroundColor Green
} else {
    Fail "새 파일이 워치에 들어간 걸 확인하지 못했습니다. '파일 복사' 창에서 '덮어쓰기'를 눌렀는지 확인한 뒤 다시 실행해 주세요." $null
}
Read-Host "엔터를 누르면 닫힙니다"
