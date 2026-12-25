# Surfaceo

Tracé ou scan d'une pièce, 14 349 teintes de nuanciers, couleurs et meubles en 3D, travaux, métré, devis PDF signé sur l'écran, fiche chantier et exports.

- iPhone Pro : scan automatique au LiDAR (murs, portes, fenêtres).
- Autres iPhone : relevé à la caméra. On vise chaque angle au sol puis le plafond, avec une loupe, une ligne verticale à aligner sur l'arête et une jauge qui se remplit tant que l'iPhone reste stable ; portes et fenêtres s'ajoutent à la main.

- Android : même relevé angle par angle avec ARCore. Sans ARCore, les cotes se saisissent à la main.

- `web/` : l'application (tout sauf le scan). `android/` : l'application Android. `ios/` : l'application iPhone, qui l'embarque et ajoute le scan LiDAR.
- L'application iPhone n'a pas encore été compilée ni essayée sur un appareil : le premier passage peut demander une correction.

## Installer sur l'iPhone sans Mac

1. Crée un dépôt GitHub **privé** et mets-y tout le contenu de ce dossier, y compris le dossier caché `.github`.
2. Onglet **Actions**, **Application iPhone**, **Run workflow**. Quand c'est vert, ouvre l'exécution et télécharge **MetrePeinture** (un zip qui contient `MetrePeinture.ipa`). Un dépôt privé consomme le quota de minutes gratuites, et les machines Mac comptent davantage.
3. Sur un PC Windows, installe iTunes et iCloud depuis le site d'Apple (pas le Microsoft Store), puis un outil de signature comme Sideloadly, branche l'iPhone, choisis le fichier `.ipa` et signe avec un identifiant Apple. C'est un outil tiers : un identifiant Apple secondaire est préférable.
4. Sur l'iPhone : Réglages, Général, VPN et gestion de l'appareil, fais confiance au certificat. Puis Confidentialité et sécurité, active le mode développeur.

## Installer avec un Mac

1. Installe Xcode, puis `brew install xcodegen`.
2. `cd ios && xcodegen generate && open MetrePeinture.xcodeproj`
3. Dans Signing & Capabilities, choisis ton équipe et change l'identifiant s'il est déjà pris. Branche l'iPhone et lance.

Avec un compte Apple gratuit, l'application expire au bout de 7 jours et doit être réinstallée par-dessus, sans la supprimer, pour garder les projets. Un compte développeur payant évite cela.

## Réussir le scan

Allume les lumières, ouvre les rideaux, avance lentement et filme chaque mur du sol au plafond. Fais une pièce à la fois. Contrôle ensuite une ou deux cotes au mètre.

## Android

Le workflow **Application Android** teste le calcul du relevé, fabrique l'APK et le publie. Lien à partager, toujours le même :
`https://github.com/ICBEST32/metre-peinture/releases/latest/download/Surfaceo.apk`

L'application propose elle-même les nouvelles versions. Android n'accepte une mise à jour que si elle est signée avec la même clé :

1. Sur Windows, avec Java installé, lance `android/cle.ps1`. La clé et son mot de passe sont créés dans `Documents\Surfaceo-cle`, hors du dépôt.
2. Sur GitHub : Settings, Secrets and variables, Actions, New repository secret. Crée `ANDROID_CLE` (contenu de `ANDROID_CLE.txt`) et `ANDROID_MOT_DE_PASSE` (contenu de `ANDROID_MOT_DE_PASSE.txt`).
3. Garde une copie du dossier en lieu sûr et ne le partage jamais. Clé perdue : plus aucune mise à jour possible.

Sans ces secrets, le workflow fabrique seulement une application d'essai séparée, sans mises à jour.

## Nuanciers

Teintes approchées pour écran, issues de `ral-colors` et `colornerd` (licences MIT ; marques et noms à leurs détenteurs). Valide toujours sur nuancier physique. Un nuancier de fabricant s'importe en CSV dans Réglages.

## Modifier l'application web

`cd web && npm install && npm run build && npm test` met aussi à jour la copie dans `ios/Web`.
