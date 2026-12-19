<#
.SYNOPSIS
  Generates lightweight web-sized copies in images/grid/ (~960px long edge, ~80% JPEG)
  and ultra-tiny blurred/halo thumbnails in images/glow/ (~64px long edge, ~72% JPEG)
  from existing images/ files. Skips ata.jpg and leaves _originals/ and full-res images/
  (including EXIF metadata) untouched.
#>
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$imagesDir = Join-Path $root "images"
$gridDir = Join-Path $imagesDir "grid"
$glowDir = Join-Path $imagesDir "glow"

New-Item -ItemType Directory -Path $gridDir -Force | Out-Null
New-Item -ItemType Directory -Path $glowDir -Force | Out-Null

$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
  Where-Object { $_.MimeType -eq "image/jpeg" }

function Save-ResizedJpeg {
  param(
    [System.Drawing.Image]$Source,
    [string]$OutPath,
    [int]$MaxEdge,
    [long]$Quality
  )

  $srcW = $Source.Width
  $srcH = $Source.Height
  $longEdge = [Math]::Max($srcW, $srcH)
  if ($longEdge -le $MaxEdge) {
    $dstW = $srcW
    $dstH = $srcH
  } else {
    $scale = $MaxEdge / [double]$longEdge
    $dstW = [Math]::Max(1, [int][Math]::Round($srcW * $scale))
    $dstH = [Math]::Max(1, [int][Math]::Round($srcH * $scale))
  }

  $bmp = New-Object System.Drawing.Bitmap($dstW, $dstH, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $bmp.SetResolution(72, 72)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($Source, 0, 0, $dstW, $dstH)
  $g.Dispose()

  $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter(
    [System.Drawing.Imaging.Encoder]::Quality,
    $Quality
  )
  $bmp.Save($OutPath, $jpegCodec, $ep)
  $ep.Dispose()
  $bmp.Dispose()

  return @{ W = $dstW; H = $dstH }
}

$files = Get-ChildItem -Path $imagesDir -File | Sort-Object Name
$count = 0
$gridBytes = 0L
$glowBytes = 0L

foreach ($file in $files) {
  # Skip About portrait (ata.jpg) and any legacy artist.jpg
  if ($file.Name -ieq "ata.jpg" -or $file.Name -ieq "artist.jpg") {
    Write-Host "SKIP: $($file.Name)"
    continue
  }

  $ext = $file.Extension.ToLowerInvariant()
  if ($ext -notin @(".jpg", ".jpeg", ".png")) {
    Write-Host "SKIP (non-raster): $($file.Name)"
    continue
  }

  $img = [System.Drawing.Image]::FromFile($file.FullName)
  try {
    $gridOut = Join-Path $gridDir $file.Name
    $glowOut = Join-Path $glowDir $file.Name

    $gridDims = Save-ResizedJpeg -Source $img -OutPath $gridOut -MaxEdge 960 -Quality 80L
    $glowDims = Save-ResizedJpeg -Source $img -OutPath $glowOut -MaxEdge 64 -Quality 72L

    $gridLen = (Get-Item $gridOut).Length
    $glowLen = (Get-Item $glowOut).Length
    $gridBytes += $gridLen
    $glowBytes += $glowLen
    $count++

    Write-Host ("{0} | grid: {1}x{2} ({3:N1} KB) | glow: {4}x{5} ({6:N1} KB)" -f `
      $file.Name, $gridDims.W, $gridDims.H, ($gridLen / 1KB), $glowDims.W, $glowDims.H, ($glowLen / 1KB))
  } finally {
    $img.Dispose()
  }
}

Write-Host ("=== DONE: {0} images | grid total: {1:N2} MB | glow total: {2:N1} KB ===" -f `
  $count, ($gridBytes / 1MB), ($glowBytes / 1KB))
