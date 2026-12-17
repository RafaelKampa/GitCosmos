$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$repoRoot = Split-Path $PSScriptRoot -Parent
$symbol = [Drawing.Image]::FromFile((Join-Path $repoRoot 'src/frontend/public/GitCosmos-favicon.png'))
$logo = [Drawing.Bitmap]::new((Join-Path $repoRoot 'src/frontend/src/shared/assets/branding/Logo_GitCosmos.png'))
# Reuse the wordmark portion of the original composite logo, without redrawing
# its letters or changing the source. The symbol is already displayed above it.
$wordmark = $logo.Clone([Drawing.Rectangle]::new(650,180,1490,440),[Drawing.Imaging.PixelFormat]::Format32bppArgb)
function Draw-FittedImage($Graphics, $Image, [Drawing.Rectangle]$Bounds) {
    $scale = [Math]::Min($Bounds.Width / $Image.Width, $Bounds.Height / $Image.Height)
    $width = [int][Math]::Round($Image.Width * $scale)
    $height = [int][Math]::Round($Image.Height * $scale)
    $Graphics.DrawImage($Image, $Bounds.X + [int](($Bounds.Width - $width) / 2), $Bounds.Y + [int](($Bounds.Height - $height) / 2), $width, $height)
}
try {
    foreach ($kind in @('WizardImage', 'WizardSmallImage')) {
        $size = if ($kind -eq 'WizardImage') { [Drawing.Size]::new(656,1256) } else { [Drawing.Size]::new(128,128) }
        $bitmap = [Drawing.Bitmap]::new($size.Width,$size.Height,[Drawing.Imaging.PixelFormat]::Format24bppRgb)
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $graphics.Clear($(if ($kind -eq 'WizardImage') { [Drawing.Color]::Black } else { [Drawing.Color]::White }))
            if ($kind -eq 'WizardImage') {
                Draw-FittedImage $graphics $symbol ([Drawing.Rectangle]::new(60,220,536,536))
                Draw-FittedImage $graphics $wordmark ([Drawing.Rectangle]::new(46,790,564,188))
            } else { Draw-FittedImage $graphics $symbol ([Drawing.Rectangle]::new(0,0,128,128)) }
            $bitmap.Save((Join-Path $repoRoot "installer/$kind.bmp"),[Drawing.Imaging.ImageFormat]::Bmp)
        } finally { $graphics.Dispose(); $bitmap.Dispose() }
    }
} finally { $symbol.Dispose(); $wordmark.Dispose(); $logo.Dispose() }
