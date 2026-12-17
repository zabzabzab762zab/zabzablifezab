# Life OS

Application personnelle d'Enzo pour gérer finances, objectifs, sport, culture et organisation.
PWA locale : fonctionne hors ligne, données chiffrées sur l'appareil, aucun serveur, aucun pisteur.

**Adresse de l'appli :** https://zabzabzab762zab.github.io/zabzablifezab/

## Installer sur iPhone

1. Ouvre l'adresse ci-dessus dans **Safari** (pas Chrome).
2. Touche le bouton **Partager** (carré avec une flèche), puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. Ouvre Life OS **depuis l'icône** de l'écran d'accueil, puis crée ton coffre.
   Important : l'appli installée et Safari ont des données séparées. Crée ton coffre dans l'appli installée.
4. Recopie la clé de secours sur papier, puis active Face ID.

## Utilisation quotidienne

- Ouverture : Face ID. En secours : la clé de 24 caractères.
- Sauvegarde : Réglages > Sauvegarde > Créer une sauvegarde > Enregistrer dans Fichiers > iCloud Drive. Une fois par semaine au moins.
- Mise à jour : quand une bannière « Nouvelle version disponible » apparaît, touche « Mettre à jour ». Tes données ne sont pas touchées.

## Pour un développeur

```bash
npm install
npm run dev        # serveur local
npm test           # tests unitaires (Vitest)
npm run test:e2e   # tests navigateur (Playwright, Chrome local)
npm run build      # build statique dans dist/
```

Le déploiement est automatique : chaque push sur `main` lance les tests puis publie sur GitHub Pages
(`.github/workflows/deploy.yml`).

Documentation : [ARCHITECTURE](ARCHITECTURE.md) · [SECURITY](SECURITY.md) · [DATA_MODEL](DATA_MODEL.md) ·
[TESTS](TESTS.md) · [ROADMAP](ROADMAP.md) · [PROJECT_STATUS](PROJECT_STATUS.md) · [CHANGELOG](CHANGELOG.md)
