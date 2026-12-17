# Changelog

## 0.2.0 — 17/12/2026 — Lot 2 : Finances
- Import du relevé CSV Revolut (compte courant, poches, compte épargne) avec aperçu avant écriture, doublons reconnus,
  paiements en attente mis à jour, opérations annulées ignorées, frais déduits, virements internes détectés.
- Catégorisation automatique (règles, puis marques connues) et « à catégoriser » groupé : un choix classe tout et crée une règle.
- Opérations : recherche, filtres, ajout/modification/suppression (avec confirmation), remboursements, dépense prévue ou non.
- Périodes de paie (paie à paie), reste à dépenser aujourd'hui avec le détail du calcul, comparaison avec la période précédente,
  évolution sur 4 périodes.
- Budgets par catégorie avec alertes 50/75/90/100 % et suggestion d'après la moyenne des 3 dernières périodes.
- Charges et revenus fixes (payé / à venir / en retard, certitude des aides, date de fin), suggestions détectées,
  export vers Calendrier (.ics avec rappels).
- Dettes : reste à rembourser, remboursements, création de la charge fixe.
- Catégories (ajout, sous-catégories, couleur, archivage) et règles (liste, suppression confirmée).
- Export CSV des opérations ; carte « reste à dépenser » sur l'accueil.

## 0.1.0 — 17/12/2026 — Lot 1 : fondations
- Projet Vite + React + TypeScript + Tailwind, PWA hors ligne installable.
- Coffre chiffré AES-256-GCM, clé de secours (PBKDF2 600k), Face ID par passkey (WebAuthn PRF + HKDF).
- Verrouillage automatique et manuel, anti-force brute.
- Sauvegarde `.lifeos` chiffrée avec contrôle d'intégrité, restauration vérifiée et confirmée, export JSON.
- Navigation iPhone/ordinateur, réglages (sécurité, sauvegarde, apparence, modules, à propos).
- Configuration centrale versionnée avec migrations.
- Tests unitaires et navigateur, déploiement GitHub Pages automatique.
