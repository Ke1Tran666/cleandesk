param(
    [string]$SourceIcon = (Join-Path $PSScriptRoot "..\..\src-tauri\icons\icon.png"),
    [string]$OutputDir = (Join-Path $PSScriptRoot "Assets")
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$SourceIcon = (Resolve-Path $SourceIcon).Path
if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$srcImage = [System.Drawing.Image]::FromFile($SourceIcon)

function Save-ResizedPng {
    param(
        [string]$FileName,
        [int]$Width,
        [int]$Height,
        [double]$IconScale = 0.85
    )

    $bmp = New-Object System.Drawing.Bitmap($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $gfx.Clear([System.Drawing.Color]::Transparent)
        $gfx.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceOver
        $gfx.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $gfx.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $gfx.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $gfx.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

        $minDim = [Math]::Min($Width, $Height)
        $drawSize = [int][Math]::Round($minDim * $IconScale)
        $x = [int][Math]::Floor(($Width - $drawSize) / 2)
        $y = [int][Math]::Floor(($Height - $drawSize) / 2)

        $rect = New-Object System.Drawing.Rectangle($x, $y, $drawSize, $drawSize)
        $gfx.DrawImage($srcImage, $rect)

        $outPath = Join-Path $OutputDir $FileName
        $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    finally {
        $gfx.Dispose()
        $bmp.Dispose()
    }
}

try {
    # Store Logo
    Save-ResizedPng -FileName "StoreLogo.png" -Width 50 -Height 50 -IconScale 0.90
    Save-ResizedPng -FileName "StoreLogo.scale-100.png" -Width 50 -Height 50 -IconScale 0.90
    Save-ResizedPng -FileName "StoreLogo.scale-200.png" -Width 100 -Height 100 -IconScale 0.90

    # Square44x44Logo (App list, Taskbar, Start menu)
    Save-ResizedPng -FileName "Square44x44Logo.png" -Width 44 -Height 44 -IconScale 0.90
    Save-ResizedPng -FileName "Square44x44Logo.scale-100.png" -Width 44 -Height 44 -IconScale 0.90
    Save-ResizedPng -FileName "Square44x44Logo.scale-200.png" -Width 88 -Height 88 -IconScale 0.90
    Save-ResizedPng -FileName "Square44x44Logo.targetsize-24_altform-unplated.png" -Width 24 -Height 24 -IconScale 0.95
    Save-ResizedPng -FileName "Square44x44Logo.targetsize-48_altform-unplated.png" -Width 48 -Height 48 -IconScale 0.95
    Save-ResizedPng -FileName "Square44x44Logo.targetsize-256_altform-unplated.png" -Width 256 -Height 256 -IconScale 0.92

    # Square71x71Logo (Small tile)
    Save-ResizedPng -FileName "Square71x71Logo.png" -Width 71 -Height 71 -IconScale 0.72
    Save-ResizedPng -FileName "Square71x71Logo.scale-200.png" -Width 142 -Height 142 -IconScale 0.72

    # Square150x150Logo (Medium tile)
    Save-ResizedPng -FileName "Square150x150Logo.png" -Width 150 -Height 150 -IconScale 0.65
    Save-ResizedPng -FileName "Square150x150Logo.scale-200.png" -Width 300 -Height 300 -IconScale 0.65

    # Wide310x150Logo (Wide tile)
    Save-ResizedPng -FileName "Wide310x150Logo.png" -Width 310 -Height 150 -IconScale 0.65
    Save-ResizedPng -FileName "Wide310x150Logo.scale-200.png" -Width 620 -Height 300 -IconScale 0.65

    # Square310x310Logo (Large tile)
    Save-ResizedPng -FileName "Square310x310Logo.png" -Width 310 -Height 310 -IconScale 0.55
    Save-ResizedPng -FileName "Square310x310Logo.scale-200.png" -Width 620 -Height 620 -IconScale 0.55

    # SplashScreen
    Save-ResizedPng -FileName "SplashScreen.png" -Width 620 -Height 300 -IconScale 0.60
    Save-ResizedPng -FileName "SplashScreen.scale-200.png" -Width 1240 -Height 600 -IconScale 0.60

    Write-Host "Generated MSIX visual assets in: $OutputDir" -ForegroundColor Green
}
finally {
    $srcImage.Dispose()
}
