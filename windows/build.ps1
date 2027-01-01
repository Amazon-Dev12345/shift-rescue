# Run from a checkout with Node.js, PowerShell and the .NET Framework 4 compiler.
param([string]$Destination = (Join-Path $PSScriptRoot '..\dist'), [string]$SdkArchive = '')
$ErrorActionPreference = 'Stop'
$name = 'shift-rescue'
$repo = Split-Path -Parent $PSScriptRoot
$version = '1.0.4443.33'
$hash = 'A570CB0767DB31C525040C4F889AA32CEDBD71FF92D5FC2E0E98B85F9530D44B'
$dir = Join-Path $Destination $name
$archive = Join-Path $Destination "$name-windows-x64.zip"
if ((Test-Path -LiteralPath $dir) -or (Test-Path -LiteralPath $archive)) { throw 'Choose a new output directory.' }
$null = New-Item -ItemType Directory -Force -Path $Destination
if (!$SdkArchive) {
    $SdkArchive = Join-Path $Destination "webview2-$version.zip"
    if (!(Test-Path -LiteralPath $SdkArchive)) {
        Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $SdkArchive
    }
}
if ((Get-FileHash -LiteralPath $SdkArchive -Algorithm SHA256).Hash -ne $hash) { throw 'Unexpected SDK checksum.' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$null = New-Item -ItemType Directory -Path $dir
$zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $SdkArchive).Path)
try {
    foreach ($item in @('lib/net462/Microsoft.Web.WebView2.Core.dll', 'lib/net462/Microsoft.Web.WebView2.WinForms.dll',
                        'runtimes/win-x64/native/WebView2Loader.dll', 'LICENSE.txt', 'NOTICE.txt')) {
        $leaf = Split-Path -Leaf $item
        if ($leaf.EndsWith('.txt')) { $leaf = 'WebView2-' + $leaf }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry($item), (Join-Path $dir $leaf))
    }
} finally { $zip.Dispose() }
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /utf8output "/out:$dir\$name.exe" "/r:$dir\Microsoft.Web.WebView2.Core.dll" "/r:$dir\Microsoft.Web.WebView2.WinForms.dll" "$PSScriptRoot\Desktop.cs"
if ($LASTEXITCODE) {throw 'Compiler error.'}
& node "$repo\build.mjs" "$dir\app.html"
if ($LASTEXITCODE) {throw 'Could not bundle app.'}
Copy-Item -LiteralPath "$repo\README.md", "$repo\LICENSE" -Destination $dir
[IO.Compression.ZipFile]::CreateFromDirectory($dir, $archive, [IO.Compression.CompressionLevel]::Optimal, $true)
Write-Output $archive
