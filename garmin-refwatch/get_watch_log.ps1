$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $root 'bin\watch_logs'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
trap {
    Write-Host "[오류] $($_.Exception.Message)" -ForegroundColor Red
    Read-Host "엔터를 누르면 닫힙니다"; exit 1
}
Write-Host "== 워치 오류 기록 가져오기 ==" -ForegroundColor Cyan
$shell = New-Object -ComObject Shell.Application
$watch = $shell.NameSpace(17).Items() | Where-Object { $_.Name -match 'Forerunner|Garmin|fr265' } | Select-Object -First 1
if (-not $watch) { Write-Host "워치가 연결돼 있지 않습니다. 케이블을 꽂고 다시 실행하세요." -ForegroundColor Red; Read-Host "엔터"; exit 1 }
$garmin = $null
foreach ($top in $watch.GetFolder.Items()) {
    if ($top.Name -eq 'GARMIN') { $garmin = $top; break }
    if ($top.IsFolder) { foreach ($sub in $top.GetFolder.Items()) { if ($sub.Name -eq 'GARMIN') { $garmin = $sub; break } } }
    if ($garmin) { break }
}
if (-not $garmin) { throw "워치에서 GARMIN 폴더를 찾지 못했습니다." }
$apps = $garmin.GetFolder.Items() | Where-Object { $_.Name -ieq 'Apps' } | Select-Object -First 1
$logs = $apps.GetFolder.Items() | Where-Object { $_.Name -ieq 'LOGS' } | Select-Object -First 1
if (-not $logs) { throw "워치에 LOGS 폴더가 없습니다." }
$dst = $shell.NameSpace($dest)
$n = 0
foreach ($f in $logs.GetFolder.Items()) { $dst.CopyHere($f, 16); $n++ }
# 다음 실행부터 앱 자체 진단 메시지도 남도록 빈 로그 파일 생성
$marker = Join-Path $env:TEMP 'REFWATCH.TXT'
Set-Content -Path $marker -Value '' -Encoding ASCII
$logs.GetFolder.CopyHere($marker, 16)
Start-Sleep -Seconds 4
Write-Host ""
Write-Host "$n 개 파일을 가져왔습니다: $dest" -ForegroundColor Green
Get-ChildItem $dest | ForEach-Object { Write-Host " - $($_.Name)" }
Start-Process explorer.exe $dest
Read-Host "엔터를 누르면 닫힙니다"
