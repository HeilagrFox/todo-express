$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
# Only initialize an unset password. Never reset an existing credential.
$state = wslc exec todo-postgres psql -U postgres -d todo -Atc "SELECT rolpassword IS NOT NULL FROM pg_authid WHERE rolname='todo_app'"
if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect local WSLC database.' }
if ("$state".Trim() -eq 'f') {
    Write-Host 'Create a password for todo_app (psql asks twice).'
    wslc exec -it todo-postgres psql -U postgres -d todo -c '\password todo_app'
    if ($LASTEXITCODE -ne 0) { throw 'Password setup failed.' }
}
$pw = Read-Host 'Password for todo_app (used by Express)' -AsSecureString
$token = Read-Host 'Choose an API token for this local run' -AsSecureString
if (!$pw.Length -or !$token.Length) { throw 'Password and token must not be empty.' }
try {
    $env:DATABASE_URL = 'postgresql://todo_app:' + [Uri]::EscapeDataString([Net.NetworkCredential]::new('', $pw).Password) + '@127.0.0.1:55432/todo'
    $env:API_TOKEN = [Net.NetworkCredential]::new('', $token).Password
    if (!$env:MOODLE_LOGIN) { $env:MOODLE_LOGIN = 'local_student' }
    if (!$env:FULL_NAME) { $env:FULL_NAME = 'Local test profile' }
    $env:HOST = '127.0.0.1'
    $env:PORT = '3000'
    node src/server.js
} finally {
    Remove-Item Env:DATABASE_URL,Env:API_TOKEN -ErrorAction SilentlyContinue
    $pw.Dispose(); $token.Dispose()
}
