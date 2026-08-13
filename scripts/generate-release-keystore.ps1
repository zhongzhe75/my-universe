param(
  [string]$KeystorePath = "android/release/my-universe-release.jks",
  [string]$Alias = "my-universe"
)

$projectRoot = Split-Path -Parent $PSScriptRoot
$absolutePath = [System.IO.Path]::GetFullPath((Join-Path $projectRoot $KeystorePath))
$releaseDirectory = Split-Path -Parent $absolutePath
New-Item -ItemType Directory -Force -Path $releaseDirectory | Out-Null

Write-Host "Generating the long-term release key at: $absolutePath"
Write-Host "keytool will request passwords interactively. Store them outside this repository."
& keytool -genkeypair -v -keystore $absolutePath -alias $Alias -keyalg RSA -keysize 4096 -validity 10000
if ($LASTEXITCODE -ne 0) { throw "keytool failed with exit code $LASTEXITCODE" }

Write-Host "Key created. Copy android/keystore.properties.example to android/keystore.properties and enter the private values."
