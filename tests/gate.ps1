# tests/gate.ps1 - quality gate: rule check + all test pages + docs/api.md fields
# Usage: powershell -ExecutionPolicy Bypass -File tests\gate.ps1
# Exit 0 only when the rule check passes, every page reports fail=0 and the field tables match.

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$gameRoot = Split-Path -Parent $PSScriptRoot
$runPs1 = Join-Path $PSScriptRoot 'run.ps1'
$rulePs1 = Join-Path $PSScriptRoot 'rulecheck.ps1'
$pages = @('smoke.html', 'contract.html', 'tool.html', 'regress.html')
$bad = 0

# step 1: harness rule check (scope / secret / dependency / assertion baseline)
Write-Host "[1/3] RULE CHECK"
& powershell -ExecutionPolicy Bypass -File $rulePs1 -Gate
if ($LASTEXITCODE -ne 0) { $bad++ }

# step 2: four test pages
Write-Host "[2/3] TEST PAGES"
foreach ($p in $pages) {
    $lastFile = Join-Path $PSScriptRoot '_last-run.txt'
    if (Test-Path $lastFile) { Remove-Item $lastFile -Force -ErrorAction SilentlyContinue }
    & powershell -ExecutionPolicy Bypass -File $runPs1 -Page $p | Out-Null
    $code = $LASTEXITCODE
    $sum = ''
    if (Test-Path $lastFile) {
        $txt = Get-Content $lastFile -Raw -Encoding UTF8
        $sum = (($txt -split "`n") | Where-Object { $_ -match '^SUMMARY' }) -join ''
    }
    Write-Host ("{0,-14} exit={1}  {2}" -f $p, $code, $sum)
    # pass=0 would mean the page produced no assertions at all: treat as failure
    if ($code -ne 0 -or $sum -notmatch 'pass=([1-9][0-9]*)\|fail=0') {
        $bad++
        if (Test-Path $lastFile) {
            Get-Content $lastFile -Encoding UTF8 | Where-Object { $_ -match '\|FAIL\|' } | ForEach-Object { Write-Host ("    " + $_) }
        }
    }
}

# step 3: field table in docs/api.md vs REC_FIELDS in js/core.js
Write-Host "[3/3] FIELD TABLE"
$apiPath = Join-Path (Join-Path $gameRoot 'docs') 'api.md'
$corePath = Join-Path (Join-Path $gameRoot 'js') 'core.js'
$api = Get-Content $apiPath -Raw -Encoding UTF8
$core = Get-Content $corePath -Raw -Encoding UTF8

$docFields = @()
$m1 = [regex]::Matches($api, '\|\s*`([A-Za-z]+)`\s*\|\s*(int|number|boolean|string)\s*\|')
foreach ($m in $m1) { $docFields += $m.Groups[1].Value }
$coreFields = @()
$m2 = [regex]::Matches($core, "\[\s*'([A-Za-z]+)'\s*,\s*'(int|num)'")
foreach ($m in $m2) { $coreFields += $m.Groups[1].Value }
# win / rank are validated outside REC_FIELDS inside checkRec()
$m3 = [regex]::Matches($core, "rec\.([A-Za-z]+)")
foreach ($m in $m3) {
    $f = $m.Groups[1].Value
    if ($coreFields -notcontains $f) { $coreFields += $f }
}

$docSorted = ($docFields | Sort-Object) -join ','
$coreSorted = ($coreFields | Sort-Object) -join ','
if ($docSorted -ne $coreSorted) {
    Write-Host ("FIELDS doc=[{0}] core=[{1}]" -f $docSorted, $coreSorted)
    $bad++
} else {
    Write-Host ("FIELDS OK ({0})" -f $docSorted)
}

if ($bad -gt 0) {
    Write-Host ("GATE FAIL ({0} checks failed)" -f $bad)
    exit 1
}
Write-Host "GATE PASS"
exit 0
