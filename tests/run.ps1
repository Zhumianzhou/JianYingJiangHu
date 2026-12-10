# tests/run.ps1 - run one test page in headless Edge and print the CASE lines
# Usage: powershell -ExecutionPolicy Bypass -File tests/run.ps1 -Page smoke.html
param(
    [string]$Page = 'smoke.html',
    [int]$Budget = 12000
)

$ErrorActionPreference = 'Stop'

# Edge writes UTF-8; without this PS decodes native stdout with the OEM codepage
# and the Chinese in the test details comes out double-encoded.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$gameRoot = Split-Path -Parent $PSScriptRoot
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edge)) { $edge = "C:\Program Files\Microsoft\Edge\Application\msedge.exe" }
if (-not (Test-Path $edge)) { Write-Host "msedge.exe not found"; exit 2 }

$pagePath = Join-Path (Join-Path $gameRoot 'tests') $Page
if (-not (Test-Path $pagePath)) { Write-Host "test page not found: $pagePath"; exit 2 }

$url = "file:///" + ($pagePath -replace '\\', '/')
$profileDir = Join-Path $env:TEMP ("jyjh-test-" + [guid]::NewGuid().ToString('N'))
$domFile = Join-Path (Join-Path $gameRoot 'tests') '_dom.html'
$rawFile = Join-Path (Join-Path $gameRoot 'tests') '_last-run.txt'

try {
    $edgeArgs = @(
        '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
        '--allow-file-access-from-files', "--user-data-dir=$profileDir",
        "--virtual-time-budget=$Budget", '--dump-dom', $url
    )
    # native stderr must not be turned into a terminating error by $ErrorActionPreference
    $ErrorActionPreference = 'SilentlyContinue'
    & $edge @edgeArgs 2>$null | Out-File -FilePath $domFile -Encoding utf8
    $ErrorActionPreference = 'Stop'

    $html = Get-Content -Path $domFile -Raw -Encoding UTF8
    if (-not $html) { Write-Host "empty dom dump"; exit 2 }

    $m = [regex]::Match($html, '<pre id="out">([\s\S]*?)</pre>')
    if (-not $m.Success) {
        Write-Host "no #out produced (page not finished)"
        exit 2
    }

    $text = $m.Groups[1].Value
    $text = $text -replace '&lt;', '<' -replace '&gt;', '>' -replace '&amp;', '&'
    Set-Content -Path $rawFile -Value $text -Encoding UTF8

    $rows = $text -split "`n"
    foreach ($r in $rows) { if ($r.Trim()) { Write-Host $r.TrimEnd() } }

    $pass = @($rows | Where-Object { $_ -match '\|PASS\|' }).Count
    $fail = @($rows | Where-Object { $_ -match '\|FAIL\|' }).Count
    Write-Host ""
    Write-Host ("RESULT pass={0} fail={1}" -f $pass, $fail)

    if ($fail -gt 0) { exit 1 } else { exit 0 }
}
finally {
    if (Test-Path $profileDir) { Remove-Item $profileDir -Recurse -Force -ErrorAction SilentlyContinue }
    if (Test-Path $domFile) { Remove-Item $domFile -Force -ErrorAction SilentlyContinue }
}
