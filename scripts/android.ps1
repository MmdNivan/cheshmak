# ─── اجرای بیلد اندروید با JDK 21 و SDK محلی ( بدون تغییر JAVA_HOME سیستم ) ──
# مسیر SDK را از android/local.properties و مسیر JDK را از android/.gradle/config.properties
# می‌خواند ( هر دو فایل در Git نیستند ). برای سیستم‌های دیگر با فایل‌های خودشان کار می‌کند.
#
# استفاده:
#   .\scripts\android.ps1                  # build:capacitor + cap sync + assembleDebug
#   .\scripts\android.ps1 -Task assembleRelease
#   .\scripts\android.ps1 -SkipWeb         # فقط gradle ( وقتی وب قبلاً sync شده )
#   .\scripts\android.ps1 -GradleOnly "--version"

param(
  [string]$Task = 'assembleDebug',
  [switch]$SkipWeb,
  [string]$GradleOnly = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $root 'android'
$localProps = Join-Path $androidDir 'local.properties'
$gradleConfig = Join-Path $androidDir '.gradle\config.properties'

function Read-PropValue([string]$path, [string]$key) {
  if (-not (Test-Path -LiteralPath $path)) { return $null }
  foreach ($line in Get-Content -LiteralPath $path -Encoding UTF8) {
    $t = $line.Trim()
    if (-not $t -or $t.StartsWith('#')) { continue }
    $eq = $t.IndexOf('=')
    if ($eq -lt 1) { continue }
    if ($t.Substring(0, $eq).Trim() -eq $key) {
      return $t.Substring($eq + 1).Trim()
    }
  }
  return $null
}

$sdkRaw = Read-PropValue $localProps 'sdk.dir'
if (-not $sdkRaw) {
  throw "مسیر SDK پیدا نشد. در $localProps خط sdk.dir=... را بگذار ( مثلاً sdk.dir=D:/Android/Sdk )."
}
$sdkDir = $sdkRaw -replace '\\\\', '\' -replace '\\:', ':'
if (-not (Test-Path -LiteralPath $sdkDir)) {
  throw "پوشه‌ی SDK وجود ندارد: $sdkDir"
}

$jdkRaw = Read-PropValue $gradleConfig 'java.home'
if (-not $jdkRaw) {
  throw "مسیر JDK پروژه پیدا نشد. در $gradleConfig خط java.home=... را بگذار ( مثلاً java.home=D:/Java/jdk-21 )."
}
$jdkDir = $jdkRaw -replace '\\\\', '\' -replace '\\:', ':'
if (-not (Test-Path -LiteralPath (Join-Path $jdkDir 'bin\java.exe'))) {
  throw "JDK معتبر در این مسیر نیست: $jdkDir"
}

$env:JAVA_HOME = $jdkDir
$env:ANDROID_HOME = $sdkDir

# در پایان، متغیرها به مقدار قبلی برمی‌گردند تا shell فراخواننده دست‌نخورده بماند
$savedJavaHome = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'Process')
$savedAndroidHome = [Environment]::GetEnvironmentVariable('ANDROID_HOME', 'Process')

function Restore-Env {
  [Environment]::SetEnvironmentVariable('JAVA_HOME', $savedJavaHome, 'Process')
  [Environment]::SetEnvironmentVariable('ANDROID_HOME', $savedAndroidHome, 'Process')
}

try {

if (-not $SkipWeb -and -not $GradleOnly) {
  Push-Location -LiteralPath $root
  try {
    & npm run build:capacitor
    if ($LASTEXITCODE -ne 0) { throw "build:capacitor ناموفق بود (exit $LASTEXITCODE)" }
    & npx cap sync android
    if ($LASTEXITCODE -ne 0) { throw "cap sync android ناموفق بود (exit $LASTEXITCODE)" }
  } finally {
    Pop-Location
  }
}

Push-Location -LiteralPath $androidDir
try {
  if ($GradleOnly) {
    & .\gradlew.bat ($GradleOnly -split '\s+')
  } else {
    & .\gradlew.bat $Task --console=plain
  }
  if ($LASTEXITCODE -ne 0) { throw "Gradle ناموفق بود (exit $LASTEXITCODE)" }
} finally {
  Pop-Location
}

} finally {
  Restore-Env
}
