<#
.SYNOPSIS
  Analyzes dominant HSL color of each image in images/ and reorders photos.js
  for smooth sequential color-harmony flow, placing all "Street" photos at the bottom.
#>

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = $PSScriptRoot
$photosPath = Join-Path $root "photos.js"
$raw = Get-Content $photosPath -Raw

# Parse existing entries preserving src, category, and hero flags
$blockMatches = [regex]::Matches($raw, '\{[^}]*\}')
$entries = @()

function Get-RgbToHsl([double]$r, [double]$g, [double]$b) {
  $rn = $r / 255.0; $gn = $g / 255.0; $bn = $b / 255.0
  $max = [Math]::Max($rn, [Math]::Max($gn, $bn))
  $min = [Math]::Min($rn, [Math]::Min($gn, $bn))
  $l = ($max + $min) / 2.0
  $d = $max - $min
  if ($d -eq 0) {
    return @{ H = 0.0; S = 0.0; L = $l }
  }
  $s = if ($l -gt 0.5) { $d / (2.0 - $max - $min) } else { $d / ($max + $min) }
  if ($max -eq $rn) {
    $h = (($gn - $bn) / $d) + $(if ($gn -lt $bn) { 6.0 } else { 0.0 })
  } elseif ($max -eq $gn) {
    $h = (($bn - $rn) / $d) + 2.0
  } else {
    $h = (($rn - $gn) / $d) + 4.0
  }
  return @{ H = $h * 60.0; S = $s; L = $l }
}

foreach ($m in $blockMatches) {
  $txt = $m.Value
  $srcM = [regex]::Match($txt, 'src:\s*"([^"]+)"')
  $catM = [regex]::Match($txt, 'category:\s*"([^"]+)"')
  if (-not $srcM.Success -or -not $catM.Success) { continue }

  $src = $srcM.Groups[1].Value
  $cat = $catM.Groups[1].Value
  $isHero = [regex]::IsMatch($txt, 'hero:\s*true')

  $fullPath = Join-Path $root $src
  $img = [System.Drawing.Image]::FromFile($fullPath)
  $origW = $img.Width
  $origH = $img.Height

  # Downsample to 24x24 to compute perceptual dominant color quickly
  $thumb = New-Object System.Drawing.Bitmap(24, 24)
  $g = [System.Drawing.Graphics]::FromImage($thumb)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
  $g.DrawImage($img, 0, 0, 24, 24)
  $g.Dispose()
  $img.Dispose()

  # Bucket hues into 12 sectors (30 deg each) + neutral bucket to find true dominant palette
  $hueBins = New-Object double[] 12
  $binR = New-Object double[] 12
  $binG = New-Object double[] 12
  $binB = New-Object double[] 12
  $sumR = 0.0; $sumG = 0.0; $sumB = 0.0; $satSum = 0.0; $lSum = 0.0; $count = 0

  for ($y = 0; $y -lt 24; $y++) {
    for ($x = 0; $x -lt 24; $x++) {
      $c = $thumb.GetPixel($x, $y)
      $hsl = Get-RgbToHsl $c.R $c.G $c.B
      $sumR += $c.R; $sumG += $c.G; $sumB += $c.B
      $satSum += $hsl.S; $lSum += $hsl.L; $count++

      # Ignore blown-out highlights / crushed blacks when picking dominant hue
      if ($hsl.S -ge 0.12 -and $hsl.L -ge 0.08 -and $hsl.L -le 0.92) {
        $bin = [int][Math]::Floor(($hsl.H % 360) / 30)
        $weight = $hsl.S * (1.0 - [Math]::Abs($hsl.L - 0.5))
        $hueBins[$bin] += $weight
        $binR[$bin] += $c.R * $weight
        $binG[$bin] += $c.G * $weight
        $binB[$bin] += $c.B * $weight
      }
    }
  }
  $thumb.Dispose()

  $bestBin = 0
  $bestWeight = 0.0
  for ($b = 0; $b -lt 12; $b++) {
    if ($hueBins[$b] -gt $bestWeight) {
      $bestWeight = $hueBins[$b]
      $bestBin = $b
    }
  }

  $avgS = $satSum / $count
  $avgL = $lSum / $count

  if ($bestWeight -gt 8.0) {
    $domR = $binR[$bestBin] / $bestWeight
    $domG = $binG[$bestBin] / $bestWeight
    $domB = $binB[$bestBin] / $bestWeight
    $domHsl = Get-RgbToHsl $domR $domG $domB
  } else {
    $domHsl = Get-RgbToHsl ($sumR / $count) ($sumG / $count) ($sumB / $count)
  }

  $h = $domHsl.H
  $s = $domHsl.S
  $l = $domHsl.L

  # Assign perceptual color-flow key:
  # 0: Cool blues / teals (165..260 deg)
  # 1: Greens (75..165 deg)
  # 2: Moody darks / neutrals / monochromes (low saturation or very dark)
  # 3: Warm golds / yellows / oranges / reds / magentas (260..360 -> 0..75 deg)
  if ($s -lt 0.14 -or $avgL -lt 0.18) {
    $band = 2
    $subKey = $avgL
  } elseif ($h -ge 165 -and $h -lt 260) {
    $band = 0
    # Flow blues -> teals smoothly (260 down toward 165)
    $subKey = 260.0 - $h
  } elseif ($h -ge 75 -and $h -lt 165) {
    $band = 1
    # Flow teal-greens (165) -> leaf greens -> yellow-greens (75)
    $subKey = 165.0 - $h
  } else {
    $band = 3
    # Wrap pinks/magentas (260..360) -> reds (0) -> oranges (30) -> warm golds (60..75)
    $wrapped = if ($h -ge 260) { $h - 260.0 } else { $h + 100.0 }
    # Reverse so yellow-gold/amber sits adjacent to neutral/moody -> orange -> red/crimson
    $subKey = 175.0 - $wrapped
  }

  $entries += [PSCustomObject]@{
    Src     = $src
    Cat     = $cat
    Hero    = $isHero
    W       = $origW
    H       = $origH
    Ratio   = [Math]::Round($origW / [double]$origH, 4)
    Hue     = [Math]::Round($h, 1)
    Sat     = [Math]::Round($s, 2)
    Light   = [Math]::Round($l, 2)
    Band    = $band
    SubKey  = [Math]::Round($subKey, 2)
  }
}

$nonStreet = $entries | Where-Object { $_.Cat -ne "Street" } | Sort-Object Band, SubKey, Light
$street    = $entries | Where-Object { $_.Cat -eq "Street" } | Sort-Object Band, SubKey, Light
$sorted    = @($nonStreet) + @($street)

# Build updated photos.js preserving exact formatting & all fields
$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("/* ==========================================================================")
[void]$sb.AppendLine("   PHOTO GALLERY DATA (photos.js)")
[void]$sb.AppendLine("   ==========================================================================")
[void]$sb.AppendLine("   Ordered by sequential color harmony (cool blues/teals -> greens ->")
[void]$sb.AppendLine("   moody neutrals -> warm golds/oranges/reds), with Street at the bottom.")
[void]$sb.AppendLine("   Each entry only needs:")
[void]$sb.AppendLine("   - src:      Path to the image inside your images/ folder")
[void]$sb.AppendLine('   - category: One of: "Street", "Creative", "Landscapes", "Wildlife", "Nature", "Automobile"')
[void]$sb.AppendLine("   - hero:     (Optional) Set hero: true to include in the hero crossfade loop")
[void]$sb.AppendLine("   ========================================================================== */")
[void]$sb.AppendLine("")
[void]$sb.AppendLine("const PHOTOS = [")

foreach ($item in $sorted) {
  [void]$sb.AppendLine("  {")
  [void]$sb.AppendLine("    src: `"$($item.Src)`",")
  [void]$sb.AppendLine("    category: `"$($item.Cat)`",")
  if ($item.Hero) {
    [void]$sb.AppendLine("    hero: true,")
  }
  [void]$sb.AppendLine("  },")
}

[void]$sb.AppendLine("];")

[System.IO.File]::WriteAllText($photosPath, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))

Write-Host "Sorted order ($($sorted.Count) photos):"
$sorted | Select-Object Src, Cat, Hero, Band, Hue, Sat, Light, Ratio | Format-Table -AutoSize
