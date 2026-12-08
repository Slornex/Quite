# Generates the Obsidian-themed NSIS installer bitmaps.
# Output: build/installerSidebar.bmp (164x314), build/installerHeader.bmp (150x57),
#         build/uninstallerSidebar.bmp (copy of sidebar)
# Run from repo root:  powershell -ExecutionPolicy Bypass -File scripts/build-installer-art.ps1

Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$buildDir = Join-Path $root 'build'
$logoPath = Join-Path $buildDir 'icon.png'

$obsidianSidebar = [System.Drawing.Color]::FromArgb(0x14, 0x14, 0x16)   # #141416
$obsidianMain    = [System.Drawing.Color]::FromArgb(0x1C, 0x1C, 0x1E)   # #1c1c1e
$obsidianBorder  = [System.Drawing.Color]::FromArgb(0x34, 0x34, 0x3A)   # #34343a
$textPrimary     = [System.Drawing.Color]::FromArgb(0xF4, 0xF4, 0xF5)   # #f4f4f5
$accent          = [System.Drawing.Color]::FromArgb(0x10, 0xB9, 0x81)   # #10b981

function New-Bitmap([int]$w, [int]$h, [System.Drawing.Color]$bg) {
    $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $brush = New-Object System.Drawing.SolidBrush($bg)
    $g.FillRectangle($brush, 0, 0, $w, $h)
    $brush.Dispose()
    return ,@($bmp, $g)
}

function Save-Bmp($bmp, [string]$path) {
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Bmp)
    $bmp.Dispose()
    Write-Host "Wrote $path"
}

# --- Sidebar: 164x314 (MUI_WELCOMEPAGE_BITMAP) --------------------------------
$logo = [System.Drawing.Image]::FromFile($logoPath)
try {
    $pair = New-Bitmap 164 314 $obsidianSidebar
    $bmp = $pair[0]; $g = $pair[1]

    # Logo, ~72px, centered, upper-middle
    $logoSize = 72
    $logoX = [int]((164 - $logoSize) / 2)
    $logoY = 88
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($logo, $logoX, $logoY, $logoSize, $logoSize)

    # "Quite" wordmark
    $font = New-Object System.Drawing.Font('Segoe UI Semibold', 20, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $fmt = New-Object System.Drawing.StringFormat
    $fmt.Alignment = [System.Drawing.StringAlignment]::Center
    $textBrush = New-Object System.Drawing.SolidBrush($textPrimary)
    $g.DrawString('Quite', $font, $textBrush, (New-Object System.Drawing.RectangleF(0, 178, 164, 34)), $fmt)
    $font.Dispose()

    # Emerald accent rule under the wordmark
    $accentBrush = New-Object System.Drawing.SolidBrush($accent)
    $g.FillRectangle($accentBrush, 62, 220, 40, 2)
    $accentBrush.Dispose()
    $textBrush.Dispose()

    Save-Bmp $bmp (Join-Path $buildDir 'installerSidebar.bmp')
    $g.Dispose()
} finally {
    $logo.Dispose()
}

# --- Header: 150x57 (MUI_HEADERIMAGE on inner pages) ---------------------------
$logo2 = [System.Drawing.Image]::FromFile($logoPath)
try {
    $pair2 = New-Bitmap 150 57 $obsidianMain
    $bmp2 = $pair2[0]; $g2 = $pair2[1]

    # 1px bottom border strip in border color
    $borderBrush = New-Object System.Drawing.SolidBrush($obsidianBorder)
    $g2.FillRectangle($borderBrush, 0, 56, 150, 1)
    $borderBrush.Dispose()

    # Small logo left
    $g2.DrawImage($logo2, 14, 14, 29, 29)

    # "Quite" text
    $font2 = New-Object System.Drawing.Font('Segoe UI Semibold', 13, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $textBrush2 = New-Object System.Drawing.SolidBrush($textPrimary)
    $g2.DrawString('Quite', $font2, $textBrush2, 50, 20)
    $font2.Dispose()
    $textBrush2.Dispose()

    Save-Bmp $bmp2 (Join-Path $buildDir 'installerHeader.bmp')
    $g2.Dispose()
} finally {
    $logo2.Dispose()
}

# Uninstaller sidebar: same artwork (electron-builder also falls back to
# installerSidebar, but an explicit file keeps intent clear).
Copy-Item (Join-Path $buildDir 'installerSidebar.bmp') (Join-Path $buildDir 'uninstallerSidebar.bmp') -Force
Write-Host "Wrote $buildDir\uninstallerSidebar.bmp"
