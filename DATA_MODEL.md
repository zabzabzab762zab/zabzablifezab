# Modèle de données

## IndexedDB `lifeos` (Dexie, version de schéma 1)

### Table `meta` (clé : `key`) : en clair, rien de personnel

| key | contenu |
| --- | --- |
| `vault.header` | `VaultHeader` : version, date, paramètres PBKDF2 + sel + DEK emballée, emplacements passkey (id, sels, DEK emballée) |
| `vault.attempts` | `{ failed, lastFailedAt }` pour l'anti-force brute |
| `appearance` | `{ theme: auto/light/dark, accent, textSize }` |

### Table `records` (clé : `id` = `<type>:<id>`, index `type`, `updatedAt`)

| champ | rôle |
| --- | --- |
| `id`, `type`, `updatedAt` | en clair, pour lister et synchroniser |
| `v` | version de l'enveloppe (1) |
| `iv`, `ct` | IV 96 bits et chiffré AES-GCM du JSON de l'enregistrement |

### Types d'enregistrements

| type | id | contenu | depuis |
| --- | --- | --- | --- |
| `config` | `main` | `AppConfig` v1 : modules activés, sécurité (verrouillage), sauvegarde (dernier export) | lot 1 |

| `fin.tx` | id aléatoire | `Transaction` : date locale `AAAA-MM-JJTHH:mm`, montant en **centimes** signé, description, type (`expense` / `income` / `transfer` / `refund`), catégorie, compte (`revolut:current|pocket|savings`, `manual`), statut (`done` / `pending`), source (manuelle ou Revolut avec empreinte), qui a classé (`rule` / `user` / `none`), prévue ?, note | lot 2 |
| `fin.categories` | `main` | liste de `Category` (id stable, nom, type, couleur, parent, archivée) | lot 2 |
| `fin.rules` | `main` | liste de `Rule` : condition (contient / égal / commence par, sens, compte) → type et/ou catégorie | lot 2 |
| `fin.recurring` | `main` | liste de `Recurring` : charge ou revenu fixe, montant, jour, fréquence, texte reconnu, début/fin, certitude, rappel | lot 2 |
| `fin.debts` | `main` | liste de `Debt` : montant initial, reste, mensualité, historique des remboursements | lot 2 |
| `fin.budgets` | `main` | liste de `Budget` : catégorie → limite par période | lot 2 |
| `fin.settings` | `main` | `FinanceSettings` v1 : jour de début par défaut (25), catégorie et montant minimum du salaire (500 €), seuils d'alerte, épargne par période | lot 2 |

### Règles de calcul (finances)

- Montants en centimes entiers : aucune erreur d'arrondi.
- Les virements internes (`transfer`) ne comptent jamais ; un remboursement (`refund`) réduit la dépense de sa catégorie.
- Période = d'une paie (revenu de la catégorie salaire ≥ minimum ; paies à moins de 10 jours fusionnées) à la suivante.
  Sans paie suivante, fin estimée au jour par défaut du mois suivant (affichée « estimée »).
- Reste à dépenser = reçu + revenus fixes **sûrs** attendus − dépensé − charges fixes à venir − épargne prévue ;
  par jour = reste ÷ jours restants. Les aides incertaines ne sont jamais comptées d'avance.
- Import Revolut : empreinte = produit + dates + montant + frais + description + solde (doublons) ;
  clé souple = produit + date de début + montant + description (paiement en attente devenu définitif).
- Les données du relevé d'Enzo ne sont jamais dans le dépôt : les tests utilisent des relevés inventés.

## Fichier de sauvegarde `.lifeos` (formatVersion 1)

```
{ format: "lifeos-backup", formatVersion: 1,
  integrity: { alg: "SHA-256", hash },            // hash de JSON.stringify(body)
  body: { createdAt, app: { version, configVersion, recordVersion },
          summary: { total, byType },
          header: VaultHeader,
          records: [{ id, type, updatedAt, v, iv(base64), ct(base64) }] } }
```
