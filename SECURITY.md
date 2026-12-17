# Sécurité

Aucune application n'est invulnérable. Ce document dit ce que Life OS protège, comment, et ses limites.

## Mécanisme

1. **Clé de données (DEK)** : 256 bits aléatoires (`crypto.getRandomValues`), créée une fois.
   Chaque enregistrement est chiffré en **AES-256-GCM** avec un **IV aléatoire de 96 bits neuf à chaque écriture**.
   Les données associées (AAD) `lifeos/record/v1/<type>/<id>` lient chaque chiffré à son emplacement :
   un enregistrement déplacé ou échangé est détecté.
2. **La DEK n'est jamais stockée en clair.** Elle est stockée « emballée » (AES-GCM, AAD `lifeos/dek/v1`) par :
   - la **clé de secours** : 24 caractères Crockford base32 (120 bits), dérivée par **PBKDF2-HMAC-SHA256, 600 000 itérations**,
     sel aléatoire de 128 bits. Elle n'est enregistrée nulle part ;
   - **Face ID** : une passkey (trousseau iCloud) avec l'extension **WebAuthn PRF**. Le secret PRF de 32 octets passe par
     **HKDF-SHA256** (sel de 128 bits). Rien de ce secret n'est stocké.
3. **En mémoire seulement** : la DEK déballée vit dans le contexte React, et disparaît au verrouillage ou à la fermeture.
4. **Verrouillage** : automatique après 1/5/15/30 min sans interaction (5 par défaut), après plus de 60 s en arrière-plan,
   à chaque redémarrage de l'appli, et manuel.
5. **Anti-force brute** (clé de secours) : à partir de 3 échecs, attente de 30 s doublée à chaque échec, plafonnée à 15 min.
   Compteur stocké dans IndexedDB : il survit au redémarrage.
6. **Sauvegarde .lifeos** : contient l'en-tête du coffre (clés emballées) et les enregistrements toujours chiffrés,
   plus un SHA-256 du contenu. La restauration vérifie format, version, intégrité, puis déchiffre chaque enregistrement
   avant de remplacer quoi que ce soit (transaction unique, confirmation obligatoire).
7. **Aucune sortie réseau** : CSP `connect-src 'self'`, pas d'analytics, pas de télémétrie, pas d'IA.
8. **Migrations** : en-tête du coffre (`version`), enveloppe d'enregistrement (`v`), configuration (`version` + migrations),
   format de sauvegarde (`formatVersion`). Une donnée plus récente que l'appli est refusée, jamais écrasée.

## Ce qui est protégé

- Quelqu'un qui prend l'iPhone déverrouillé : l'appli demande Face ID ou la clé.
- La lecture des fichiers de l'appli (sauvegarde iPhone, copie d'IndexedDB, fichier .lifeos volé) : tout est chiffré.
- La modification d'une sauvegarde ou de la base : détectée par GCM et le SHA-256.

## Limites connues

- **Code de l'iPhone** : iOS accepte le code de l'appareil à la place de Face ID. Quiconque connaît ce code peut ouvrir l'appli.
- **Perte totale** : sans passkey ET sans clé de secours, les données sont irrécupérables. Personne ne peut les récupérer.
- **iPhone compromis** (jailbreak, logiciel espion) : un attaquant qui contrôle l'appareil pendant que l'appli est ouverte peut lire la mémoire.
- **En clair, par conception** : dans `meta`, l'apparence et le compteur d'échecs ; dans les enregistrements, `type`, `id` et `updatedAt`
  (ex. on peut compter les transactions, pas les lire) ; dans une sauvegarde, date, version et nombre d'éléments par type.
- **Compteur d'échecs** : effaçable par quelqu'un qui manipule directement le stockage ; la vraie protection reste l'entropie de 120 bits.
- **Stockage iOS** : supprimer l'icône ou effacer les données de sites efface le coffre. iOS peut aussi vider le stockage en cas de
  manque de place grave. Seules les sauvegardes protègent de ces cas.
- **Code public** : le code est lisible sur GitHub (pas les données). Un compte GitHub compromis pourrait publier une version
  malveillante : protège ton compte GitHub (mot de passe unique + double authentification).
- **Face ID lié au domaine** : la passkey est liée à `zabzabzab762zab.github.io`. Changer d'adresse obligera à réactiver Face ID
  (la clé de secours, elle, marche partout).
- **Dépendances de build** : `npm audit` signale 4 alertes modérées dans `glob`/`minimatch` via `workbox-build`
  (outil de build uniquement, absent de l'appli livrée).

## Signaler un problème

Ouvre une issue sur le dépôt, sans jamais y joindre de données personnelles ni de sauvegarde.
