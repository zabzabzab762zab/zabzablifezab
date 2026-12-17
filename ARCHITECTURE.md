# Architecture

## Choix

| Brique | Choix | Raison |
| --- | --- | --- |
| UI | React 19 + TypeScript (strict) + Tailwind CSS 4, build Vite | Statique, sans serveur ; Next.js n'apporterait rien sans serveur. |
| Routage | Routeur à hash maison (`src/app/router.ts`) | Fonctionne sur GitHub Pages et hors ligne sans réécriture serveur. |
| Hors ligne / installation | vite-plugin-pwa (Workbox), manifeste, `apple-touch-icon` | Toutes les ressources sont pré-cachées. |
| Stockage | IndexedDB via Dexie 4 | Robuste, volumineux, standard. |
| Chiffrement | Web Crypto (AES-256-GCM, PBKDF2, HKDF), WebAuthn PRF | Natif dans Safari, aucune dépendance crypto. |
| Icônes | lucide-react | Libre (ISC), cohérent. |
| Hébergement | GitHub Pages via GitHub Actions | Gratuit, ne sert que le code. |

## Couches

```
src/
  core/            logique sans interface, testée unitairement
    crypto/        AES-GCM, dérivation de clés, clé de secours, passkey (Face ID)
    storage/       schéma IndexedDB + RecordStore (interface) + EncryptedRecordStore
    vault/         création, déverrouillage, Face ID, anti-force brute
    backup/        sauvegarde .lifeos, restauration, CSV, enregistrement de fichier
    config/        configuration versionnée (+ migrations) et apparence
  app/             contexte du coffre, routeur, navigation, verrouillage auto, shell
  screens/         écrans hors navigation : bienvenue, verrou, restauration
  modules/         une page ou un dossier par module (home, finances, goals, sport, more, settings…)
    finances/
      domain/      logique pure testée : montants, Revolut, règles, import, périodes, calculs, .ics
      data/        FinanceProvider : charge/enregistre via RecordStore (un enregistrement chiffré par opération)
      ui/          écrans (vue, opérations, import, budgets, fixes, dettes, catégories, réglages)
  ui/              composants partagés (Page, Group, Row, Button, Sheet…) et formatage
```

Règles :
- Les modules n'accèdent jamais à IndexedDB : ils passent par `RecordStore` (`useVault().store`).
  Une future synchronisation = une nouvelle implémentation de `RecordStore`, sans toucher aux modules.
- La clé de données ne vit que dans `vaultContext` (mémoire), et disparaît au verrouillage.
- La configuration (modules visibles, délais, etc.) est un enregistrement chiffré versionné (`config/config.ts`) :
  modifier l'interface ne supprime jamais de données.
- L'apparence (thème, couleur) est en clair dans `meta`, pour que l'écran de verrouillage soit déjà au bon thème.

## Déploiement

`BASE_PATH` (ex. `/zabzablifezab/`) est fixé par le workflow. En production, une Content-Security-Policy stricte
est injectée dans `index.html` (`connect-src 'self'`) : l'appli ne peut envoyer de données vers aucun autre site.
