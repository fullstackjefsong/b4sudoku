# Builds dist\BBBSudoku-Setup.exe: one self-contained installer/launcher with the game embedded.
# Uses the C# compiler that ships with Windows (.NET Framework 4.x), so no extra tools are required.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$installer = Join-Path $root 'installer'
$dist = Join-Path $root 'dist'
$obj = Join-Path $root 'dist\obj'
New-Item -ItemType Directory -Force $dist, $obj | Out-Null

$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
if (-not (Test-Path $csc)) { throw 'The .NET Framework 4.x C# compiler (csc.exe) was not found.' }

$version = (Get-Content -Raw (Join-Path $root 'package.json') | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw "package.json version '$version' must be MAJOR.MINOR.PATCH." }

$icon = Join-Path $installer 'bbbsudoku.ico'
if (-not (Test-Path $icon)) {
    # PNG-compressed ICO entries (Vista+) generated from the 512px app icon.
    Add-Type -AssemblyName System.Drawing
    $source = [System.Drawing.Image]::FromFile((Join-Path $root 'icons\icon-512.png'))
    $images = @()
    foreach ($size in 256, 48, 32, 16) {
        $bitmap = New-Object System.Drawing.Bitmap $size, $size
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.DrawImage($source, 0, 0, $size, $size)
        $graphics.Dispose()
        $stream = New-Object System.IO.MemoryStream
        $bitmap.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
        $bitmap.Dispose()
        $images += , @($size, $stream.ToArray())
    }
    $source.Dispose()
    $out = New-Object System.IO.MemoryStream
    $writer = New-Object System.IO.BinaryWriter $out
    $writer.Write([UInt16]0); $writer.Write([UInt16]1); $writer.Write([UInt16]$images.Count)
    $offset = 6 + 16 * $images.Count
    foreach ($entry in $images) {
        $dim = if ($entry[0] -ge 256) { 0 } else { $entry[0] }
        $writer.Write([byte]$dim); $writer.Write([byte]$dim); $writer.Write([byte]0); $writer.Write([byte]0)
        $writer.Write([UInt16]1); $writer.Write([UInt16]32)
        $writer.Write([UInt32]$entry[1].Length); $writer.Write([UInt32]$offset)
        $offset += $entry[1].Length
    }
    foreach ($entry in $images) { $writer.Write([byte[]]$entry[1]) }
    $writer.Flush()
    [System.IO.File]::WriteAllBytes($icon, $out.ToArray())
    Write-Host "Generated $icon"
}

$assemblyInfo = Join-Path $obj 'AssemblyInfo.cs'
@"
using System.Reflection;
[assembly: AssemblyTitle("Beaver Bing Bing Bing Sudoku")]
[assembly: AssemblyProduct("BBBSudoku")]
[assembly: AssemblyCompany("SONG Labs")]
[assembly: AssemblyCopyright("SONG Labs")]
[assembly: AssemblyVersion("$version.0")]
[assembly: AssemblyFileVersion("$version.0")]
"@ | Set-Content -Encoding ASCII $assemblyInfo

# Must match the public-file whitelist in server.mjs.
$publicFiles = 'index.html', 'styles.css', 'app.js', 'sudoku.js', 'worker.js', 'art.js', 'audio.js', 'quips.js', 'songlabs.png',
    'manifest.webmanifest', 'icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'sw.js'
$resources = foreach ($file in $publicFiles) {
    $full = Join-Path $root ($file -replace '/', '\')
    if (-not (Test-Path $full)) { throw "Missing game file: $file" }
    "/resource:$full,web/$file"
}

$output = Join-Path $dist 'BBBSudoku-Setup.exe'
$cscArgs = @('/nologo', '/target:winexe', '/optimize+', "/out:$output", "/win32icon:$icon",
    '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll') + $resources + @((Join-Path $installer 'BBBSudoku.cs'), $assemblyInfo)
& $csc $cscArgs
if ($LASTEXITCODE -ne 0) { throw "csc failed with exit code $LASTEXITCODE" }
Write-Host ("Built {0} (v{1}, {2:N0} KB)" -f $output, $version, ((Get-Item $output).Length / 1KB))
