$ErrorActionPreference = 'Stop'

$securePassword = Read-Host 'Enter the password for your local PostgreSQL postgres account' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)

try {
  $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  $env:PGPASSWORD = $plainPassword

  $exists = psql -w -U postgres -d postgres -tAc "select 1 from pg_database where datname = 'agham_angat'"
  if ($LASTEXITCODE -ne 0) { throw 'Could not connect to PostgreSQL. Check the password and ensure the PostgreSQL service is running.' }

  if ([string]$exists -ne '1') {
    createdb -w -U postgres agham_angat
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the agham_angat database.' }
  }

  psql -w -v ON_ERROR_STOP=1 -U postgres -d agham_angat -f database/001_initial.sql
  if ($LASTEXITCODE -ne 0) { throw 'Could not apply the database migration.' }
  psql -w -v ON_ERROR_STOP=1 -U postgres -d agham_angat -f database/002_scisense.sql
  if ($LASTEXITCODE -ne 0) { throw 'Could not apply the SCISENSE database migration.' }
  psql -w -v ON_ERROR_STOP=1 -U postgres -d agham_angat -f database/003_assessment_versions.sql
  if ($LASTEXITCODE -ne 0) { throw 'Could not apply the assessment-version migration.' }

  $encodedPassword = [Uri]::EscapeDataString($plainPassword)
  $randomBytes = New-Object byte[] 48
  $randomGenerator = New-Object Security.Cryptography.RNGCryptoServiceProvider
  $randomGenerator.GetBytes($randomBytes)
  $randomGenerator.Dispose()
  $jwtSecret = [Convert]::ToBase64String($randomBytes)
  $environment = @(
    "DATABASE_URL=postgresql://postgres:${encodedPassword}@localhost:5432/agham_angat"
    "JWT_SECRET=$jwtSecret"
    'API_PORT=3001'
  )
  Set-Content -LiteralPath '.env' -Value $environment -Encoding utf8
  npm run content:import
  if ($LASTEXITCODE -ne 0) { throw 'Could not import the SCISENSE source documents.' }
  Write-Host 'Local PostgreSQL database is ready. Run: npm run dev' -ForegroundColor Green
}
finally {
  $env:PGPASSWORD = $null
  if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
  $plainPassword = $null
}
