$ErrorActionPreference = "Stop"

# Create bin directory if it doesn't exist
$BinDir = Join-Path -Path $PSScriptRoot -ChildPath "../src-tauri/bin"
if (-not (Test-Path -Path $BinDir)) {
    New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
}

$DestFile = Join-Path -Path $BinDir -ChildPath "ffmpeg.exe"

if (Test-Path -Path $DestFile) {
    Write-Host "ffmpeg.exe already exists at $DestFile. Skipping download."
    exit 0
}

$Url = "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip"
$ZipFile = Join-Path -Path $PSScriptRoot -ChildPath "ffmpeg.zip"
$TempDir = Join-Path -Path $PSScriptRoot -ChildPath "ffmpeg_temp"

Write-Host "Downloading FFmpeg from $Url..."
$ProgressPreference = 'SilentlyContinue'
Invoke-WebRequest -Uri $Url -OutFile $ZipFile

Write-Host "Extracting FFmpeg..."
if (Test-Path -Path $TempDir) {
    Remove-Item -Recurse -Force $TempDir
}
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
Expand-Archive -Path $ZipFile -DestinationPath $TempDir

Write-Host "Copying ffmpeg.exe to $DestFile..."
$FfmpegExe = Get-ChildItem -Path $TempDir -Filter "ffmpeg.exe" -Recurse | Select-Object -First 1
if (-not $FfmpegExe) {
    throw "ffmpeg.exe not found in extracted archive."
}

Copy-Item -Path $FfmpegExe.FullName -Destination $DestFile -Force

Write-Host "Cleaning up temporary files..."
Remove-Item -Force $ZipFile
Remove-Item -Recurse -Force $TempDir

Write-Host "FFmpeg setup completed successfully!"
