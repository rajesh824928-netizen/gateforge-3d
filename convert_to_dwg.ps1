<#
  Optional helper to convert exported CNC .dxf files to native AutoCAD .dwg (R2018)
  Requires free ODA File Converter (https://www.opendesign.com/guestfiles/oda_file_converter)

  Usage:
    .\convert_to_dwg.ps1 -InputFolder "C:\Users\You\Downloads" -OutputFolder ".\dwg_out"
#>
param(
  [string]$InputFolder = "$env:USERPROFILE\Downloads",
  [string]$OutputFolder = "$PSScriptRoot\dwg_out",
  [string]$TargetVersion = "ACAD2018"
)

$odaPaths = @(
  "C:\Program Files\ODA\ODAFileConverter\ODAFileConverter.exe",
  "C:\Program Files (x86)\ODA\ODAFileConverter\ODAFileConverter.exe"
)
$oda = $odaPaths | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $oda) {
  Write-Host "ODA File Converter not found." -ForegroundColor Yellow
  Write-Host "Install the free tool from: https://www.opendesign.com/guestfiles/oda_file_converter"
  Write-Host "Note: Your exported .dxf files ALREADY open directly in AutoCAD, LibreCAD, SolidWorks, Fusion 360, SheetCam, and CypCut!"
  exit 1
}

New-Item -ItemType Directory -Force -Path $OutputFolder | Out-Null
& $oda $InputFolder $OutputFolder $TargetVersion "DWG" "0" "1" "*.dxf"
Write-Host "Converted DXF files to $TargetVersion DWG in: $OutputFolder" -ForegroundColor Green
