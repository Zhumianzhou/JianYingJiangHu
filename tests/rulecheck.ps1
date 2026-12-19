# tests/rulecheck.ps1 - harness rule check (R1 / R2 / R3 of AGENTS.md)
# Usage:
#   powershell -ExecutionPolicy Bypass -File tests\rulecheck.ps1 -Staged   # pre-commit hook
#   powershell -ExecutionPolicy Bypass -File tests\rulecheck.ps1 -Gate     # called by tests\gate.ps1
# Exit 0 only when every rule passes; otherwise prints [FAIL] lines and exits 1.
# ASCII only (PS 5.1 reads scripts as ANSI when there is no BOM).

param(
    [switch]$Staged,
    [switch]$Gate
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
$script:bad = 0

function Fail([string]$tag, [string]$msg) {
    Write-Host ("[FAIL] " + $tag + " " + $msg)
    $script:bad++
}

if (-not $Staged -and -not $Gate) { $Staged = $true }

function Invoke-Git([string[]]$gitArgs) {
    $ErrorActionPreference = 'SilentlyContinue'
    $out = & git -C $root @gitArgs 2>$null
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    $lines = @()
    if ($null -ne $out) { $lines = @($out | ForEach-Object { $_.ToString() }) }
    return @{ code = $code; lines = $lines }
}

# ---- rules tables (must match AGENTS.md) ----
$allow = @(
    '^index\.html$', '^styles\.css$', '^README\.md$', '^AGENTS\.md$', '^CONTEXT\.md$',
    '^js/[^/]+\.js$', '^docs/[^/]+\.md$', '^tests/[^/]+\.(html|ps1|json)$',
    '^tools/[^/]+\.js$', '^\.githooks/pre-commit$'
)
$harness = @('AGENTS.md', 'README.md', 'CONTEXT.md', 'tests/rulecheck.ps1', 'tests/gate.ps1', 'tests/baseline.json', '.githooks/pre-commit')
$forbid = @('^\.git/', '^node_modules/', '^package\.json$', '^package-lock\.json$', '^tests/rulecheck\.ps1$', '^tests/gate\.ps1$', '^\.githooks/pre-commit$')

# ---- collect changed files ----
$files = @()
if ($Staged) {
    $r = Invoke-Git @('diff', '--cached', '--name-only')
    $files = @($r.lines | ForEach-Object { $_.Trim() } | Where-Object { $_ })
} else {
    $r = Invoke-Git @('status', '--porcelain', '-uall')
    foreach ($ln in $r.lines) {
        if ($ln.Length -lt 4) { continue }
        $p = $ln.Substring(3).Trim()
        if ($p -match ' -> ') { $p = ($p -split ' -> ')[-1] }
        $p = $p.Trim('"')
        if ($p) { $files += $p }
    }
}
$files = @($files | ForEach-Object { $_.Replace('\', '/') } | Sort-Object -Unique)

$isPureHarness = ($files.Count -gt 0)
foreach ($f in $files) { if ($harness -notcontains $f) { $isPureHarness = $false } }

# ---- R1 / R2 path check ----
foreach ($f in $files) {
    $blocked = $false
    foreach ($pat in $forbid) { if ($f -match $pat) { $blocked = $true } }
    if ($blocked) {
        # pure harness commit (every changed file is part of the harness itself) is allowed
        if ($isPureHarness) { continue }
        Fail 'R2' ("forbidden path: " + $f + " (harness files must be committed alone)")
        continue
    }
    $okPath = $false
    foreach ($pat in $allow) { if ($f -match $pat) { $okPath = $true } }
    if (-not $okPath) { Fail 'R1' ("outside allowlist: " + $f) }
}

# ---- R3 secret scan ----
$secretPatterns = @(
    @{ name = 'private-key'; re = '-----BEGIN [A-Z ]*PRIVATE KEY-----' },
    @{ name = 'aws-key'; re = 'AKIA[0-9A-Z]{16}' },
    @{ name = 'sk-token'; re = 'sk-[A-Za-z0-9_-]{16,}' },
    @{ name = 'assign-secret'; re = "(?i)(password|passwd|secret|token|api_key|apikey)\s*[:=]\s*['`"][^'`"]{6,}['`"]" }
)

function Test-SecretContent([string]$name, [string[]]$lines) {
    $ln = 0
    foreach ($line in $lines) {
        $ln++
        foreach ($p in $secretPatterns) {
            if ($line -match $p.re) {
                Fail 'R3' ("secret pattern " + $p.name + " at " + $name + ":" + $ln)
                return
            }
        }
    }
}

$binaryRx = '\.(png|jpg|jpeg|gif|webp|ico|woff2?|mp3|wav|ogg|zip)$'
if ($Staged) {
    foreach ($f in $files) {
        if ($f -eq 'tests/rulecheck.ps1') { continue }
        if ($f -match $binaryRx) { continue }
        $r = Invoke-Git @('show', (':' + $f))
        if ($r.code -ne 0) { continue }
        Test-SecretContent $f $r.lines
    }
} else {
    $lr = Invoke-Git @('ls-files')
    $tracked = @($lr.lines | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    $scan = @(@($tracked) + @($files) | Sort-Object -Unique)
    foreach ($f in $scan) {
        if ($f -eq 'tests/rulecheck.ps1') { continue }
        if ($f -match $binaryRx) { continue }
        $full = Join-Path $root $f
        if (-not (Test-Path $full)) { continue }
        $content = Get-Content -Path $full -Raw -Encoding UTF8
        if ($null -eq $content) { continue }
        Test-SecretContent $f @($content -split "`n")
    }
}

# ---- R3 dependency / external reference check ----
foreach ($f in $files) {
    if ($f -match '^(package\.json|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$' -or $f -match '^node_modules/') {
        Fail 'R3' ("dependency file not allowed: " + $f)
    }
}

$diffArgs = @('diff', '-U0', '--', '*.html', '*.js', '*.css')
if ($Staged) { $diffArgs = @('diff', '--cached', '-U0', '--', '*.html', '*.js', '*.css') }
else { $diffArgs = @('diff', '-U0', 'HEAD', '--', '*.html', '*.js', '*.css') }
$dr = Invoke-Git $diffArgs
foreach ($line in $dr.lines) {
    if ($line.StartsWith('+') -and -not $line.StartsWith('+++')) {
        $add = $line.Substring(1).Trim()
        if ($add -match '<script[^>]+src\s*=\s*["'']https?:' -or
            $add -match '<link[^>]+href\s*=\s*["'']https?:' -or
            $add -match '\bfetch\s*\(' -or
            $add -match 'XMLHttpRequest' -or
            $add -match 'new\s+WebSocket' -or
            $add -match 'from\s+["'']https?:') {
            $short = $add
            if ($short.Length -gt 70) { $short = $short.Substring(0, 70) }
            Fail 'R3' ("external/dynamic reference added: " + $short)
        }
    }
}

# ---- R2 assertion baseline (counts may only grow) ----
$basePath = Join-Path (Join-Path $root 'tests') 'baseline.json'
if (Test-Path $basePath) {
    $base = (Get-Content -Path $basePath -Raw -Encoding UTF8) | ConvertFrom-Json
    foreach ($prop in $base.PSObject.Properties) {
        $page = $prop.Name
        $min = [int]$prop.Value
        $full = Join-Path (Join-Path $root 'tests') $page
        if (-not (Test-Path $full)) { Fail 'R2' ("test page missing: " + $page); continue }
        $txt = Get-Content -Path $full -Raw -Encoding UTF8
        $cnt = ([regex]::Matches($txt, "ok\('")).Count
        if ($cnt -lt $min) { Fail 'R2' ("assertions reduced in " + $page + ": " + $cnt + " < baseline " + $min) }
    }
    $h = Invoke-Git @('show', 'HEAD:tests/baseline.json')
    if ($h.code -eq 0) {
        $old = ($h.lines -join "`n") | ConvertFrom-Json
        foreach ($prop in $old.PSObject.Properties) {
            $np = $base.PSObject.Properties[$prop.Name]
            if ($null -eq $np) { Fail 'R2' ("baseline entry removed: " + $prop.Name) }
            elseif ([int]$np.Value -lt [int]$prop.Value) { Fail 'R2' ("baseline lowered for " + $prop.Name + ": " + $np.Value + " < " + $prop.Value) }
        }
    }
}

if ($script:bad -gt 0) {
    Write-Host ("RULE CHECK FAIL (" + $script:bad + " violations)")
    exit 1
}
Write-Host ("RULE CHECK PASS (" + $files.Count + " files checked)")
exit 0
