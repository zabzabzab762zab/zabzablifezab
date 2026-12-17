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

Les types financiers (transactions, catégories, budgets, charges, aides, dettes, objectifs d'épargne…) arrivent au lot 2
et seront décrits ici.

## Fichier de sauvegarde `.lifeos` (formatVersion 1)

```
{ format: "lifeos-backup", formatVersion: 1,
  integrity: { alg: "SHA-256", hash },            // hash de JSON.stringify(body)
  body: { createdAt, app: { version, configVersion, recordVersion },
          summary: { total, byType },
          header: VaultHeader,
          records: [{ id, type, updatedAt, v, iv(base64), ct(base64) }] } }
```
