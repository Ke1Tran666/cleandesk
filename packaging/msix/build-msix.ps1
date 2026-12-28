param(
    [string]$IdentityName = $env:MSIX_IDENTITY_NAME,
    [string]$Publisher = $env:MSIX_PUBLISHER,
    [string]$PublisherDisplayName = $env:MSIX_PUBLISHER_DISPLAY_NAME,
    [string]$DisplayName = $env:MSIX_DISPLAY_NAME,
    [ValidateSet("x64", "arm64")]
    [string]$Arch = "x64",
    [string]$OutputDir = "",
    [switch]$SkipBuild,
    [switch]$SelfSign
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$TauriConfPath = Join-Path $RepoRoot "src-tauri\tauri.conf.json"
$TemplatePath = Join-Path $PSScriptRoot "AppxManifest.template.xml"
$AssetsDir = Join-Path $PSScriptRoot "Assets"

if ([string]::IsNullOrWhiteSpace($OutputDir)) {
    $OutputDir = Join-Path $RepoRoot "target\msix"
}

if ([string]::IsNullOrWhiteSpace($IdentityName)) {
    $IdentityName = "Ke1Tran666.CleanDeskPCCleanerDiskDevCache"
}
if ([string]::IsNullOrWhiteSpace($Publisher)) {
    $Publisher = "CN=2962EF2F-DC1C-4659-A40F-67BB8184F0A1"
}
if ([string]::IsNullOrWhiteSpace($PublisherDisplayName)) {
    $PublisherDisplayName = "Ke1Tran666"
}
if ([string]::IsNullOrWhiteSpace($DisplayName)) {
    $DisplayName = "CleanDesk: PC Cleaner, Disk & Dev Cache"
}

# Read version from tauri.conf.json and normalize to 4-part MSIX version (X.Y.Z.0)
$tauriConf = Get-Content $TauriConfPath -Raw | ConvertFrom-Json
$rawVersion = [string]$tauriConf.version
$cleanVersion = ($rawVersion -split '[-+]')[0]
$parts = $cleanVersion.Split('.')
while ($parts.Count -lt 4) {
    $parts += "0"
}
$msixVersion = ($parts[0..3] -join '.')

# Locate Windows SDK tools (makeappx.exe, signtool.exe)
function Find-WindowsSdkTool {
    param([string]$ToolName)
    $cmd = Get-Command $ToolName -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $candidates = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\$ToolName" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending
    if ($candidates -and $candidates.Count -gt 0) {
        return $candidates[0].FullName
    }
    throw "Could not find $ToolName. Please install the Windows 10/11 SDK."
}

$makeAppx = Find-WindowsSdkTool "makeappx.exe"
Write-Host "Using MakeAppx: $makeAppx" -ForegroundColor Cyan

# Ensure MSIX visual assets exist
if (-not (Test-Path (Join-Path $AssetsDir "StoreLogo.png"))) {
    Write-Host "MSIX assets not found; generating from src-tauri\icons\icon.png..." -ForegroundColor Cyan
    & (Join-Path $PSScriptRoot "generate-assets.ps1")
}

# Build release binary unless -SkipBuild is set
$targetTriple = if ($Arch -eq "arm64") { "aarch64-pc-windows-msvc" } else { "" }
if (-not $SkipBuild) {
    Write-Host "Building CleanDesk release binary (pnpm tauri build --no-bundle)..." -ForegroundColor Cyan
    Push-Location $RepoRoot
    try {
        if ($targetTriple) {
            pnpm tauri build --no-bundle --target $targetTriple
        } else {
            pnpm tauri build --no-bundle
        }
        if ($LASTEXITCODE -ne 0) {
            throw "Tauri build failed with exit code $LASTEXITCODE"
        }
    }
    finally {
        Pop-Location
    }
}

$releaseDir = if ($targetTriple) {
    Join-Path $RepoRoot "target\$targetTriple\release"
} else {
    Join-Path $RepoRoot "target\release"
}

$exePath = Join-Path $releaseDir "cleandesk.exe"
if (-not (Test-Path $exePath)) {
    throw "Release binary not found at $exePath. Run without -SkipBuild first."
}

# Prepare staging directory
$stagingDir = Join-Path $OutputDir "staging-$Arch"
if (Test-Path $stagingDir) {
    Remove-Item $stagingDir -Recurse -Force
}
New-Item -ItemType Directory -Path $stagingDir -Force | Out-Null

Copy-Item $exePath -Destination (Join-Path $stagingDir "cleandesk.exe") -Force

# Copy WebView2Loader.dll if present next to binary
$webviewDll = Join-Path $releaseDir "WebView2Loader.dll"
if (Test-Path $webviewDll) {
    Copy-Item $webviewDll -Destination (Join-Path $stagingDir "WebView2Loader.dll") -Force
}

Copy-Item $AssetsDir -Destination (Join-Path $stagingDir "Assets") -Recurse -Force

# Render AppxManifest.xml
$escapedDisplayName = [System.Security.SecurityElement]::Escape($DisplayName)
$escapedPublisherDisplayName = [System.Security.SecurityElement]::Escape($PublisherDisplayName)
$manifestXml = Get-Content $TemplatePath -Raw -Encoding UTF8
$manifestXml = $manifestXml.Replace("{{IDENTITY_NAME}}", $IdentityName)
$manifestXml = $manifestXml.Replace("{{PUBLISHER}}", $Publisher)
$manifestXml = $manifestXml.Replace("{{PUBLISHER_DISPLAY_NAME}}", $escapedPublisherDisplayName)
$manifestXml = $manifestXml.Replace("{{DISPLAY_NAME}}", $escapedDisplayName)
$manifestXml = $manifestXml.Replace("{{VERSION}}", $msixVersion)
$manifestXml = $manifestXml.Replace("{{ARCH}}", $Arch)

$manifestOut = Join-Path $stagingDir "AppxManifest.xml"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($manifestOut, $manifestXml, $utf8NoBom)

# Pack .msix
$msixFileName = "CleanDesk_${cleanVersion}_${Arch}.msix"
$msixPath = Join-Path $OutputDir $msixFileName

Write-Host "Packing $msixFileName (version $msixVersion)..." -ForegroundColor Cyan
& $makeAppx pack /o /v /d $stagingDir /p $msixPath
if ($LASTEXITCODE -ne 0) {
    throw "makeappx.exe failed with exit code $LASTEXITCODE"
}

# Optional local self-signing for sideload testing (Microsoft Store does NOT need self-signing)
if ($SelfSign) {
    $signTool = Find-WindowsSdkTool "signtool.exe"
    $cert = Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.Subject -eq $Publisher } | Select-Object -First 1
    if (-not $cert) {
        Write-Host "Creating self-signed test certificate for $Publisher..." -ForegroundColor Cyan
        $cert = New-SelfSignedCertificate `
            -Type Custom `
            -Subject $Publisher `
            -KeyUsage DigitalSignature `
            -FriendlyName "CleanDesk MSIX Dev Test" `
            -CertStoreLocation "Cert:\CurrentUser\My" `
            -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
    }
    Write-Host "Signing $msixFileName with thumbprint $($cert.Thumbprint)..." -ForegroundColor Cyan
    & $signTool sign /fd SHA256 /sha1 $cert.Thumbprint $msixPath
    if ($LASTEXITCODE -ne 0) {
        throw "signtool.exe failed with exit code $LASTEXITCODE"
    }
}

$sizeMb = [Math]::Round((Get-Item $msixPath).Length / 1MB, 2)
Write-Host ""
Write-Host "MSIX package created successfully:" -ForegroundColor Green
Write-Host "  Path:    $msixPath ($sizeMb MB)"
Write-Host "  Version: $msixVersion"
Write-Host "  Arch:    $Arch"
if (-not $SelfSign) {
    Write-Host "  Ready to upload directly to Microsoft Partner Center!" -ForegroundColor Green
}
