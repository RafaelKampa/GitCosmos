$ErrorActionPreference='Stop'
# Encode the existing transparent artwork as Windows/PWA resources; preserve the original.
Add-Type -AssemblyName System.Drawing
$repoRoot=Split-Path $PSScriptRoot -Parent
$source=[Drawing.Image]::FromFile((Join-Path $repoRoot 'src/frontend/public/GitCosmos-favicon.png'))
$frames=[Collections.Generic.List[object]]::new()
$iconRoot=Join-Path $repoRoot 'src/frontend/public/icons'
New-Item -ItemType Directory -Force -Path $iconRoot | Out-Null
try{
 foreach($size in @(16,24,32,48,64,128,192,256,512)){
  $bitmap=[Drawing.Bitmap]::new($size,$size,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics=[Drawing.Graphics]::FromImage($bitmap)
  $stream=[IO.MemoryStream]::new()
  try{
   $graphics.Clear([Drawing.Color]::Transparent)
   $graphics.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
   $graphics.PixelOffsetMode=[Drawing.Drawing2D.PixelOffsetMode]::HighQuality
   $scale=[Math]::Min($size/$source.Width,$size/$source.Height)
   $width=[int][Math]::Round($source.Width*$scale);$height=[int][Math]::Round($source.Height*$scale)
   $graphics.DrawImage($source,[int](($size-$width)/2),[int](($size-$height)/2),$width,$height)
   $bitmap.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
   $bytes=$stream.ToArray()
   if($size -in 192,512){[IO.File]::WriteAllBytes((Join-Path $iconRoot "gitcosmos-$size.png"),$bytes)}
   elseif($size -le 256){$frames.Add(@{size=$size;bytes=$bytes})}
  }finally{$graphics.Dispose();$bitmap.Dispose();$stream.Dispose()}
 }
 $file=[IO.File]::Create((Join-Path $repoRoot 'installer/GitCosmos.ico'))
 $writer=[IO.BinaryWriter]::new($file)
 try{
  $writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]$frames.Count)
  $offset=6+16*$frames.Count
  foreach($frame in $frames){$dimension=if($frame.size -eq 256){0}else{$frame.size};$writer.Write([byte]$dimension);$writer.Write([byte]$dimension);$writer.Write([byte]0);$writer.Write([byte]0);$writer.Write([uint16]1);$writer.Write([uint16]32);$writer.Write([uint32]$frame.bytes.Length);$writer.Write([uint32]$offset);$offset+=$frame.bytes.Length}
  foreach($frame in $frames){$writer.Write([byte[]]$frame.bytes)}
 }finally{$writer.Dispose();$file.Dispose()}
}finally{$source.Dispose()}
