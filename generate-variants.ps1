<#
.SYNOPSIS
  Generates lightweight web-sized copies in images/grid/ (~960px long edge, ~80% JPEG)
  and pre-blurred, color-boosted ambient copies in images/glow/ (~160px long edge,
  smooth Gaussian blur + saturation/brightness baked in, ~82% JPEG) from existing images/.
  Skips ata.jpg/artist.jpg and leaves _originals/ and full-res images/ (EXIF intact) untouched.
#>
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$csharpCode = @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class GlowBaker {
  private static float[] BuildGaussianKernel(int radius, float sigma) {
    int size = radius * 2 + 1;
    float[] kernel = new float[size];
    float sum = 0f;
    float denom = 2f * sigma * sigma;
    for (int i = -radius; i <= radius; i++) {
      float v = (float)Math.Exp(-(i * i) / denom);
      kernel[i + radius] = v;
      sum += v;
    }
    for (int i = 0; i < size; i++) kernel[i] /= sum;
    return kernel;
  }

  public static void BakeBlurAndBoost(Bitmap bmp, int radius, float sigma, int passes, float saturate, float brightness) {
    int w = bmp.Width;
    int h = bmp.Height;
    var rect = new Rectangle(0, 0, w, h);
    var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format24bppRgb);
    int stride = data.Stride;
    byte[] raw = new byte[stride * h];
    Marshal.Copy(data.Scan0, raw, 0, raw.Length);

    float[] bufA = new float[w * h * 3];
    float[] bufB = new float[w * h * 3];

    // Unpack BGR bytes to RGB floats with saturation & brightness boost baked in
    for (int y = 0; y < h; y++) {
      int rowOff = y * stride;
      for (int x = 0; x < w; x++) {
        int bi = rowOff + x * 3;
        float b = raw[bi];
        float g = raw[bi + 1];
        float r = raw[bi + 2];
        float luma = 0.2126f * r + 0.7152f * g + 0.0722f * b;
        r = (luma + (r - luma) * saturate) * brightness;
        g = (luma + (g - luma) * saturate) * brightness;
        b = (luma + (b - luma) * saturate) * brightness;
        int fi = (y * w + x) * 3;
        bufA[fi] = Math.Max(0f, Math.Min(255f, r));
        bufA[fi + 1] = Math.Max(0f, Math.Min(255f, g));
        bufA[fi + 2] = Math.Max(0f, Math.Min(255f, b));
      }
    }

    float[] kernel = BuildGaussianKernel(radius, sigma);

    for (int p = 0; p < passes; p++) {
      // Horizontal pass (clamp-to-edge so corners never darken)
      for (int y = 0; y < h; y++) {
        int row = y * w;
        for (int x = 0; x < w; x++) {
          float rr = 0f, gg = 0f, bb = 0f;
          for (int k = -radius; k <= radius; k++) {
            int sx = x + k;
            if (sx < 0) sx = 0;
            else if (sx >= w) sx = w - 1;
            int si = (row + sx) * 3;
            float wt = kernel[k + radius];
            rr += bufA[si] * wt;
            gg += bufA[si + 1] * wt;
            bb += bufA[si + 2] * wt;
          }
          int di = (row + x) * 3;
          bufB[di] = rr;
          bufB[di + 1] = gg;
          bufB[di + 2] = bb;
        }
      }

      // Vertical pass (clamp-to-edge)
      for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) {
          float rr = 0f, gg = 0f, bb = 0f;
          for (int k = -radius; k <= radius; k++) {
            int sy = y + k;
            if (sy < 0) sy = 0;
            else if (sy >= h) sy = h - 1;
            int si = (sy * w + x) * 3;
            float wt = kernel[k + radius];
            rr += bufB[si] * wt;
            gg += bufB[si + 1] * wt;
            bb += bufB[si + 2] * wt;
          }
          int di = (y * w + x) * 3;
          bufA[di] = rr;
          bufA[di + 1] = gg;
          bufA[di + 2] = bb;
        }
      }
    }

    // Pack RGB floats back to BGR bytes
    for (int y = 0; y < h; y++) {
      int rowOff = y * stride;
      for (int x = 0; x < w; x++) {
        int fi = (y * w + x) * 3;
        int bi = rowOff + x * 3;
        raw[bi] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(bufA[fi + 2])));
        raw[bi + 1] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(bufA[fi + 1])));
        raw[bi + 2] = (byte)Math.Max(0, Math.Min(255, (int)Math.Round(bufA[fi])));
      }
    }

    Marshal.Copy(raw, 0, data.Scan0, raw.Length);
    bmp.UnlockBits(data);
  }
}
"@
Add-Type -TypeDefinition $csharpCode -ReferencedAssemblies System.Drawing

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$imagesDir = Join-Path $root "images"
$gridDir = Join-Path $imagesDir "grid"
$glowDir = Join-Path $imagesDir "glow"

New-Item -ItemType Directory -Path $gridDir -Force | Out-Null
New-Item -ItemType Directory -Path $glowDir -Force | Out-Null

$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
  Where-Object { $_.MimeType -eq "image/jpeg" }

function New-ResizedBitmap {
  param(
    [System.Drawing.Image]$Source,
    [int]$MaxEdge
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
  return $bmp
}

function Save-Jpeg {
  param(
    [System.Drawing.Bitmap]$Bitmap,
    [string]$OutPath,
    [long]$Quality
  )
  $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter(
    [System.Drawing.Imaging.Encoder]::Quality,
    $Quality
  )
  $Bitmap.Save($OutPath, $jpegCodec, $ep)
  $ep.Dispose()
}

$files = Get-ChildItem -Path $imagesDir -File | Sort-Object Name
$count = 0
$gridBytes = 0L
$glowBytes = 0L

foreach ($file in $files) {
  if ($file.Name -ieq "ata.jpg" -or $file.Name -ieq "artist.jpg") {
    Write-Host "SKIP: $($file.Name)"
    continue
  }
  $ext = $file.Extension.ToLowerInvariant()
  if ($ext -notin @(".jpg", ".jpeg", ".png")) {
    continue
  }

  $img = [System.Drawing.Image]::FromFile($file.FullName)
  try {
    $gridOut = Join-Path $gridDir $file.Name
    $glowOut = Join-Path $glowDir $file.Name

    if (-not (Test-Path $gridOut)) {
      $gridBmp = New-ResizedBitmap -Source $img -MaxEdge 960
      Save-Jpeg -Bitmap $gridBmp -OutPath $gridOut -Quality 80L
      $gridBmp.Dispose()
    }

    # Pre-bake smooth 2-pass Gaussian blur + saturation/brightness boost into ~160px glow asset
    $glowBmp = New-ResizedBitmap -Source $img -MaxEdge 160
    [GlowBaker]::BakeBlurAndBoost($glowBmp, 12, 6.0, 2, 1.85, 1.12)
    Save-Jpeg -Bitmap $glowBmp -OutPath $glowOut -Quality 82L
    $gw = $glowBmp.Width
    $gh = $glowBmp.Height
    $glowBmp.Dispose()

    $gridLen = (Get-Item $gridOut).Length
    $glowLen = (Get-Item $glowOut).Length
    $gridBytes += $gridLen
    $glowBytes += $glowLen
    $count++

    Write-Host ("{0} | baked glow: {1}x{2} ({3:N1} KB)" -f $file.Name, $gw, $gh, ($glowLen / 1KB))
  } finally {
    $img.Dispose()
  }
}

Write-Host ("=== DONE: {0} images | grid total: {1:N2} MB | baked glow total: {2:N1} KB (avg {3:N1} KB) ===" -f `
  $count, ($gridBytes / 1MB), ($glowBytes / 1KB), (($glowBytes / 1KB) / [Math]::Max(1, $count)))
