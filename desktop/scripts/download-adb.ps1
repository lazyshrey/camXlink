$ErrorActionPreference = "Stop"

# Create bin directory if it doesn't exist
$BinDir = Join-Path -Path $PSScriptRoot -ChildPath "../src-tauri/bin"
if (-not (Test-Path -Path $BinDir)) {
    New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
}

$AdbExe = Join-Path -Path $BinDir -ChildPath "adb.exe"
$AdbDll1 = Join-Path -Path $BinDir -ChildPath "AdbWinApi.dll"
$AdbDll2 = Join-Path -Path $BinDir -ChildPath "AdbWinUsbApi.dll"

if ((Test-Path -Path $AdbExe) -and (Test-Path -Path $AdbDll1) -and (Test-Path -Path $AdbDll2)) {
    Write-Host "ADB binaries already exist in $BinDir. Skipping download."
    exit 0
}

$Url = "https://dl.google.com/android/repository/platform-tools-latest-windows.zip"
$ZipFile = Join-Path -Path $PSScriptRoot -ChildPath "platform-tools.zip"
$TempDir = Join-Path -Path $PSScriptRoot -ChildPath "platform_tools_temp"

Write-Host "Downloading ADB Platform Tools from $Url..."
$ProgressPreference = 'SilentlyContinue'
Invoke-WebRequest -Uri $Url -OutFile $ZipFile

Write-Host "Extracting Platform Tools..."
if (Test-Path -Path $TempDir) {
    Remove-Item -Recurse -Force $TempDir
}
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
Expand-Archive -Path $ZipFile -DestinationPath $TempDir

Write-Host "Copying ADB binaries to $BinDir..."
$ExtractedAdb = Get-ChildItem -Path $TempDir -Filter "adb.exe" -Recurse | Select-Object -First 1
$ExtractedDll1 = Get-ChildItem -Path $TempDir -Filter "AdbWinApi.dll" -Recurse | Select-Object -First 1
$ExtractedDll2 = Get-ChildItem -Path $TempDir -Filter "AdbWinUsbApi.dll" -Recurse | Select-Object -First 1

if (-not $ExtractedAdb) { throw "adb.exe not found in extracted archive." }
if (-not $ExtractedDll1) { throw "AdbWinApi.dll not found in extracted archive." }
if (-not $ExtractedDll2) { throw "AdbWinUsbApi.dll not found in extracted archive." }

Copy-Item -Path $ExtractedAdb.FullName -Destination $AdbExe -Force
Copy-Item -Path $ExtractedDll1.FullName -Destination $AdbDll1 -Force
Copy-Item -Path $ExtractedDll2.FullName -Destination $AdbDll2 -Force

Write-Host "Cleaning up temporary files..."
Remove-Item -Force $ZipFile
Remove-Item -Recurse -Force $TempDir

Write-Host "ADB setup completed successfully!"
