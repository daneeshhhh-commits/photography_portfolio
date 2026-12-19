<#
.SYNOPSIS
  Backs up original images to _originals/ and resizes/compresses large JPEGs
  in images/ for fast web loading while preserving EXIF metadata.
#>

param(
  [int]$MaxLongEdge = 2000,
  [long]$JpegQuality = 82
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$root = $PSScriptRoot
$imagesDir = Join-Path $root "images"
$backupDir = Join-Path $root "_originals"

if (-not (Test-Path $imagesDir)) {
  throw "images/ folder not found at $imagesDir"
}

if (-not (Test-Path $backupDir)) {
  New-Item -ItemType Directory -Path $backupDir | Out-Null
}

# Look up the built-in JPEG encoder & configure quality parameter
$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
  Where-Object { $_.MimeType -eq "image/jpeg" } |
  Select-Object -First 1

$encoderParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encoderParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter(
  [System.Drawing.Imaging.Encoder]::Quality,
  $JpegQuality
)

$imageExtensions = @(".jpg", ".jpeg")
$files = Get-ChildItem -Path $imagesDir -File |
  Where-Object { $imageExtensions -contains $_.Extension.ToLowerInvariant() } |
  Sort-Object Name

$totalBeforeBytes = [long]0
$totalAfterBytes  = [long]0
$results = @()

foreach ($file in $files) {
  $backupPath = Join-Path $backupDir $file.Name

  # 1. Back up the untouched original once (never overwrite an existing backup)
  if (-not (Test-Path $backupPath)) {
    Copy-Item -Path $file.FullName -Destination $backupPath
  }

  $beforeBytes = (Get-Item $backupPath).Length
  $totalBeforeBytes += $beforeBytes

  # Read dimensions and EXIF from the untouched backup source
  $srcImg = [System.Drawing.Image]::FromFile($backupPath)
  try {
    $origW = $srcImg.Width
    $origH = $srcImg.Height
    $longEdge = [Math]::Max($origW, $origH)

    # Skip images already within web size (e.g. 1080px / 1620px exports)
    if ($longEdge -le $MaxLongEdge) {
      $afterBytes = $file.Length
      $totalAfterBytes += $afterBytes
      $results += [PSCustomObject]@{
        File       = $file.Name
        Status     = "Skipped (<= ${MaxLongEdge}px)"
        Dimensions = "${origW}x${origH}"
        BeforeKB   = [Math]::Round($beforeBytes / 1KB, 1)
        AfterKB    = [Math]::Round($afterBytes / 1KB, 1)
        SavedPct   = [Math]::Round((1 - ($afterBytes / $beforeBytes)) * 100, 1)
      }
      continue
    }

    # Calculate proportional target dimensions
    $scale = $MaxLongEdge / [double]$longEdge
    $newW = [Math]::Max(1, [int][Math]::Round($origW * $scale))
    $newH = [Math]::Max(1, [int][Math]::Round($origH * $scale))

    $destBmp = New-Object System.Drawing.Bitmap($newW, $newH, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    try {
      $destBmp.SetResolution($srcImg.HorizontalResolution, $srcImg.VerticalResolution)

      $g = [System.Drawing.Graphics]::FromImage($destBmp)
      $imgAttrs = New-Object System.Drawing.Imaging.ImageAttributes
      try {
        # TileFlipXY prevents dark 1px edge halos on high-quality bicubic downscales
        $imgAttrs.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
        $g.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
        $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

        $destRect = New-Object System.Drawing.Rectangle(0, 0, $newW, $newH)
        $g.DrawImage($srcImg, $destRect, 0, 0, $origW, $origH, [System.Drawing.GraphicsUnit]::Pixel, $imgAttrs)
      } finally {
        $imgAttrs.Dispose()
        $g.Dispose()
      }

      # Copy all EXIF / TIFF metadata items (ISO, shutter speed, aperture, focal length, etc.)
      foreach ($prop in $srcImg.PropertyItems) {
        try {
          $destBmp.SetPropertyItem($prop)
        } catch {
          # Ignore unsupported/malformed proprietary tags
        }
      }

      # Save to a temp file first, then atomically replace the original filename
      $tempPath = "$($file.FullName).tmp"
      $destBmp.Save($tempPath, $jpegCodec, $encoderParams)
      Move-Item -Path $tempPath -Destination $file.FullName -Force
    } finally {
      $destBmp.Dispose()
    }

    $afterBytes = (Get-Item $file.FullName).Length
    $totalAfterBytes += $afterBytes

    $results += [PSCustomObject]@{
      File       = $file.Name
      Status     = "Resized"
      Dimensions = "${origW}x${origH} -> ${newW}x${newH}"
      BeforeKB   = [Math]::Round($beforeBytes / 1KB, 1)
      AfterKB    = [Math]::Round($afterBytes / 1KB, 1)
      SavedPct   = [Math]::Round((1 - ($afterBytes / $beforeBytes)) * 100, 1)
    }
  } finally {
    $srcImg.Dispose()
  }
}

$results | Format-Table -AutoSize

$beforeMB = [Math]::Round($totalBeforeBytes / 1MB, 2)
$afterMB  = [Math]::Round($totalAfterBytes / 1MB, 2)
$totalSavedPct = if ($totalBeforeBytes -gt 0) {
  [Math]::Round((1 - ($totalAfterBytes / $totalBeforeBytes)) * 100, 1)
} else { 0 }

Write-Host ""
Write-Host ("Total before: {0} MB  ->  Total after: {1} MB  (Saved {2}%)" -f $beforeMB, $afterMB, $totalSavedPct)
