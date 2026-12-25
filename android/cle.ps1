# Crée la clé de signature Android de Surfaceo, hors du dépôt. À lancer une seule fois.
param([string]$Dossier = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Surfaceo-cle'))
$ErrorActionPreference = 'Stop'
$cle = Join-Path $Dossier 'surfaceo.p12'
if (Test-Path $cle) { Write-Host "La clé existe déjà : $cle. Rien n'a été changé."; return }
$keytool = (Get-Command keytool -ErrorAction SilentlyContinue).Source
if (-not $keytool) { $keytool = Get-ChildItem "$env:ProgramFiles\Java\*\bin\keytool.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName }
if (-not $keytool) { throw 'Java est introuvable : installe Java, puis relance.' }
New-Item -ItemType Directory -Force $Dossier | Out-Null
$octets = New-Object byte[] 24
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($octets)
$env:SURFACEO_MDP = -join ($octets | ForEach-Object { $_.ToString('x2') })
try {
    $ErrorActionPreference = 'Continue'
    & $keytool -genkeypair -alias surfaceo -keyalg RSA -keysize 2048 -validity 10000 -storetype PKCS12 -keystore $cle -storepass:env SURFACEO_MDP -keypass:env SURFACEO_MDP -dname 'CN=Surfaceo'
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $cle)) { throw 'La clé n''a pas pu être créée.' }
    [IO.File]::WriteAllText((Join-Path $Dossier 'ANDROID_CLE.txt'), [Convert]::ToBase64String([IO.File]::ReadAllBytes($cle)))
    [IO.File]::WriteAllText((Join-Path $Dossier 'ANDROID_MOT_DE_PASSE.txt'), $env:SURFACEO_MDP)
} finally { Remove-Item Env:SURFACEO_MDP }
Write-Host "Clé créée dans $Dossier. Garde une copie de ce dossier en lieu sûr et ne le partage jamais."
