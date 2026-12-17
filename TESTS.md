# Tests

Dernière exécution : 17/12/2026, lot 1.

## Unitaires (Vitest, `npm test`) : 33/33 réussis

| Domaine | Ce qui est vérifié |
| --- | --- |
| AES-GCM | aller-retour ; IV neuf à chaque chiffrement (200 tirages) ; mauvaise clé refusée ; chiffré altéré refusé ; changement de contexte (AAD) refusé ; clé de mauvaise taille refusée |
| Clé de secours | 24 caractères valides, unique ; saisie tolérante (minuscules, espaces, tirets, O/0, I/L/1) ; saisie invalide détectée |
| Coffre | création + déverrouillage ; aucune clé en clair dans `meta` ; pas de second coffre ; mauvaise clé comptée, blocage après 3 échecs ; clé mal formée non comptée ; remise à zéro après succès ; persistance après redémarrage ; progression du blocage plafonnée |
| Stockage chiffré | création, lecture, modification, liste, suppression ; aucun texte en clair dans IndexedDB ; échange d'enregistrements détecté ; lecture avec une autre clé refusée |
| Sauvegarde | restauration sur appareil vide ; aucune donnée ni clé en clair dans le fichier ; écrasement complet ; fichier modifié ou tronqué détecté ; autre fichier et version plus récente refusés ; mauvaise clé refusée ; enregistrement d'une autre clé détecté |
| CSV | séparateur `;`, virgule décimale, guillemets, neutralisation des formules, BOM |
| Configuration | modules par défaut ; fusion avec valeurs stockées ; version future refusée ; donnée illisible remplacée par défauts |

## Navigateur (Playwright + Chrome, `npm run test:e2e`) : 18/18 réussis

Chaque scénario tourne en **iPhone 13 (390×844)**, **iPhone SE (375×667)** et **ordinateur (1280×800)** :
confirmation de clé erronée refusée ; cycle complet (création, réglage persistant, sauvegarde téléchargée sans clé en clair,
verrouillage, mauvaise clé, déverrouillage, redémarrage, restauration avec confirmation) ; fichier abîmé refusé ;
**Face ID simulé** (authentificateur virtuel avec PRF) : activation puis déverrouillage après redémarrage ;
**hors ligne** après la première visite ; pas de débordement horizontal, 5 onglets, zones tactiles ≥ 44 px.

## Limites des tests

- Chrome, pas Safari : WebKit ne peut pas être téléchargé dans l'environnement de build.
- Face ID réel et installation : confirmés à la main sur l'iPhone (ci-dessous).

## Vérifié sur l'iPhone 13 d'Enzo (iOS 26.6.2), 17/12/2026

- [x] Installation depuis Safari, ouverture depuis l'icône.
- [x] Activation Face ID dans l'appli installée (extension PRF).
- [x] Déverrouillage Face ID après fermeture complète de l'appli.
- [x] Sauvegarde vers Fichiers > iCloud Drive.
- [ ] Restauration depuis ce fichier sur l'iPhone (non testée à la main ; couverte par les tests automatiques).
- [x] Mode avion : l'appli s'ouvre.
- [ ] Verrouillage après plus d'une minute en arrière-plan.
