<#
  Routine-FTP-Deploy (Plesk, itprofi-4u.de)
    backend-php   -> /api.itprofi-4u.de/     (API, Docroot = dieser Ordner)
    frontend/dist -> /bewerbungs.itprofi-4u.de/

  Start (aus dem Repo-Root):
    powershell -ExecutionPolicy Bypass -File .opencode\skills\deploy\deploy-ftp.ps1

  Optionen:
    -SkipBuild    frontend/dist ist schon aktuell (Build ueberspringen)
    -VerifyOnly   nur die HTTPS-Checks ausfuehren, nichts hochladen
    -SkipVerify   nur hochladen, nicht pruefen

  Creds: .deploy/ftp.env (gitignored, Format KEY=VALUE) oder Env FTP_HOST/FTP_USER/FTP_PASS
  Front-Controller (index.php/.htaccess) wird ZULETZT hochgeladen, damit ein
  abgebrochener Transfer die laufende App nicht laehmt.

  Hinweis: FTP uebertraegt im Klartext. Passwoerter mit @ : / % muessen in der
  Session-URL URL-kodiert werden (aktueller Host: alnum + ~, unkritisch).
#>
param(
  [switch]$SkipBuild,
  [switch]$VerifyOnly,
  [switch]$SkipVerify
)

$ErrorActionPreference = 'Stop'
$Repo   = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$ApiHost = 'api.itprofi-4u.de'
$WebHost = 'bewerbungs.itprofi-4u.de'

# ---------------------------------------------------------------- Creds -----
$envFile = Join-Path $Repo '.deploy\ftp.env'
if (Test-Path $envFile) {
  Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
      Set-Item -Path "env:$($Matches[1])" -Value $Matches[2].Trim()
    }
  }
}
if (-not $env:FTP_HOST) { Set-Item -Path 'env:FTP_HOST' -Value 'itprofi-4u.de' }
if (-not ($env:FTP_USER -and $env:FTP_PASS)) {
  throw "Keine FTP-Zugangsdaten. '$envFile' anlegen (FTP_HOST=, FTP_USER=, FTP_PASS=) - die Datei ist gitignored."
}

# ------------------------------------------------------------ Upload --------
if (-not $VerifyOnly) {
  # 1. Frontend-Build
  if (-not $SkipBuild) {
    Write-Host '== Build: frontend ==' -ForegroundColor Cyan
    Push-Location (Join-Path $Repo 'frontend')
    npm run build
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw 'Frontend-Build fehlgeschlagen.' }
    Pop-Location
  }

  # 2. Server-.htaccess erzeugen: lokale Dev-Variante (APP_ENV=dev, UTF-8-
  #    Kommentare) NIE hochladen - hier APP_ENV=production + Deny fuer .env.
  $tmp = Join-Path $env:TEMP ('deploy-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null

  $ht = Get-Content -Raw -Encoding UTF8 -Path (Join-Path $Repo 'backend-php\.htaccess')
  $ht = $ht -replace '(?m)^#.*(?:\r?\n|$)', ''          # Kommentare (inkl. Nicht-ASCII) raus
  $ht = $ht -replace 'SetEnv APP_ENV dev', 'SetEnv APP_ENV production'
  $deny = @'
<FilesMatch "^\.env">
  Require all denied
</FilesMatch>
'@
  $ht = $ht.TrimEnd() + "`r`n`r`n" + $deny + "`r`n"
  Set-Content -Path (Join-Path $tmp 'htaccess') -Value $ht -Encoding Ascii

  # 3. WinSCP-Script: src -> vendor -> public -> index.php/.htaccess zuletzt
  $scp = 'C:\Program Files (x86)\WinSCP\WinSCP.com'
  if (-not (Test-Path $scp)) { $scp = Join-Path $env:ProgramFiles 'WinSCP\WinSCP.com' }
  if (-not (Test-Path $scp)) { throw 'WinSCP.com nicht gefunden (bitte WinSCP installieren).' }

  $url = 'ftp://{0}:{1}@{2}/' -f $env:FTP_USER, $env:FTP_PASS, $env:FTP_HOST
  $wscp = @"
option batch abort
option confirm off
option transfer binary
open "$url" -passive=on
put "$Repo\backend-php\src" /api.itprofi-4u.de/
put "$Repo\backend-php\vendor" /api.itprofi-4u.de/
put "$Repo\backend-php\public" /api.itprofi-4u.de/
put "$Repo\backend-php\index.php" /api.itprofi-4u.de/
put "$tmp\htaccess" /api.itprofi-4u.de/.htaccess
put "$Repo\frontend\dist\*" /bewerbungs.itprofi-4u.de/
close
exit
"@
  $scpScript = Join-Path $tmp 'deploy.txt'
  $scpLog    = Join-Path $tmp 'deploy.log'
  Set-Content -Path $scpScript -Value $wscp -Encoding Ascii

  Write-Host "== Upload via WinSCP (Log: $scpLog) ==" -ForegroundColor Cyan
  & $scp "/script=$scpScript" "/log=$scpLog"
  if ($LASTEXITCODE -ne 0) {
    Write-Host '--- WinSCP-Log (Tail) ---' -ForegroundColor Red
    Get-Content $scpLog -Tail 40 | Write-Host
    throw "WinSCP-Fehler, Exit-Code $LASTEXITCODE"
  }
}

if ($SkipVerify) { Write-Host 'Upload fertig (-SkipVerify).' -ForegroundColor Yellow; exit 0 }

# -------------------------------------------------------- Verifikation ------
Write-Host '== Verifikation ==' -ForegroundColor Cyan
$checks = @()

$health = (curl.exe -s --max-time 25 "https://$ApiHost/health") -join ''
$checks += [pscustomobject]@{
  Check = "GET /health ($ApiHost)"
  Ok    = ($health -match '"status"\s*:\s*"ok"')
  Detail = ($health -replace '\s+', ' ').Substring(0, [Math]::Min(100, $health.Length))
}

$db = (curl.exe -s --max-time 25 "https://$ApiHost/db-check") -join ''
$checks += [pscustomobject]@{
  Check = 'GET /db-check'
  Ok    = ($db -match '"success"\s*:\s*true')
  Detail = (($db -replace '\s+', ' ').Substring(0, [Math]::Min(100, $db.Length)))
}

$localIdx = Get-Content -Raw -Path (Join-Path $Repo 'frontend\dist\index.html')
$m = [regex]::Match($localIdx, 'assets/index-[A-Za-z0-9_-]+\.js')
$front = (curl.exe -s --max-time 25 "https://$WebHost/") -join ''
$checks += [pscustomobject]@{
  Check = "GET / ($WebHost) == lokaler Build"
  Ok    = ($m.Success -and $front -match [regex]::Escape($m.Value))
  Detail = $(if ($m.Success) { $m.Value } else { 'kein assets/index-*.js im lokalen dist' })
}

$cors = (curl.exe -s -i --max-time 25 -X OPTIONS `
  -H "Origin: https://$WebHost" `
  -H 'Access-Control-Request-Method: POST' `
  -H 'Access-Control-Request-Headers: content-type' `
  "https://$ApiHost/login") -join "`n"
$checks += [pscustomobject]@{
  Check = 'OPTIONS-Preflight /login (CORS)'
  Ok    = ($cors -match "(?im)^Access-Control-Allow-Origin:\s*https://$([regex]::Escape($WebHost))\s*$")
  Detail = $(if ($cors -match '(?im)^Access-Control-Allow-Origin:.*$') { $Matches[0].Trim() } else { 'kein ACAO-Header' })
}

$checks | Format-Table -AutoSize
if ($checks.Ok -contains $false) {
  Write-Host 'FEHLGESCHLAGEN - siehe Tabelle.' -ForegroundColor Red
  exit 1
}
Write-Host 'Alle Checks gruen.' -ForegroundColor Green
