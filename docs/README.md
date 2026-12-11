# Documentation Mutafriches

> API d'analyse de mutabilité des friches urbaines - Beta.gouv / ADEME

## Documentation disponible

### Pour les développeurs

- **[Module Enrichissement](./enrichissement.md)** - Collecte automatique des données via APIs externes
- **[Sources de données externes](./sources-donnees-externes.md)** - Doc partenaires (champs récupérés, traitement, critères alimentés) — générée via `pnpm docs:sources:gen`
- **[Algorithme d'Évaluation](./evaluation-mutabilite.md)** - Calcul des indices de mutabilité
- **[Matrice de scoring](./matrice-scoring.md)** - Score de chaque réponse par usage, poids, critères excluants, évolution par version — générée via `pnpm docs:matrice:gen`
- **[Tracking & Analytics](./analytics-tracking.md)** - Événements, session vs utilisateur, requêtes Metabase
- **[Export CNIG Friches](./export-cnig.md)** - Export d'un inventaire partenaire au standard national (couverture des 51 attributs)
- **[Table attributaire](./table-attributaire.md)** - Sites évalués ou partenaires d'une commune : critères, mutabilité, route publique et peuplement
- **[Ajouter un partenaire](./ajout-partenaire.md)** - Todolist pour publier une nouvelle page partenaire multisite
- **[Ouvrir un accès API](./acces-api-integrateur.md)** - Modèle d'onboarding à dupliquer dans Notion (fiche, checklist, mails, curls) et référence (whitelist d'origines, limites)
- **[Vulnérabilités de dépendances](./security/vulnerabilites-acceptees.md)** - Suivi `pnpm audit` : corrections, acceptations justifiées, planchers d'override
- **[Arborescence des pages de documentation](./arborescence-pages-documentation.md)** - Pages de documentation et d'information technique de l'UI : routes, points d'entrée, sources des données
- **[Sujets à traiter](./SUJETS-A-TRAITER.md)** - Sujets écartés des PR, avec leur préalable
- **[Ops](./ops/README.md)** - Scalingo (connexion, logs, psql en lecture), base locale (restauration de dump, purge des caches) et issues d'alerte des sources externes

### Pour les intégrateurs

- **[Guide d'Intégration](./integration/README.md)** - Intégrer Mutafriches dans votre site web (iframe ou API REST directe)

## Vue d'ensemble du système

```
┌──────────────────────┐
│  Identifiant(s)      │
│  cadastral(s)        │
│  (1 à 60 parcelles)  │
└──────────┬───────────┘
           │
           ↓
┌──────────────────────┐
│  ENRICHISSEMENT      │ ←── APIs externes + 12 bases locales
│  Domaines métier     │     (IGN, Enedis, GeoRisques, ZAER...)
└──────────┬───────────┘
           │
           ↓
┌──────────────────────┐
│  ÉVALUATION          │ ←── Matrice 32 critères × 7 usages
│  Mutabilité          │
└──────────┬───────────┘
           │
           ↓
     Indice 0-100%
     pour 7 usages
```

## Démarrage rapide

### Enrichir un site (mono-parcelle)

```bash
POST /enrichissement
{
  "identifiant": "25056000HZ0346"
}
```

### Enrichir un site (multi-parcelle, 1 à 60)

```bash
POST /enrichissement
{
  "identifiants": ["25056000HZ0346", "25056000HZ0347"]
}
```

**Réponse** : Site enrichi avec ~25 critères (surfaces, distances, risques, zonages, ZAER...)

### Évaluer la mutabilité

```bash
POST /evaluation/calculer
{
  "donneesEnrichies": { ... },
  "donneesComplementaires": { ... }
}
```

**Réponse** : Indices de mutabilité 0-100% pour 7 usages + fiabilité

## Architecture

### Monorepo

```
mutafriches/
├── apps/
│   ├── api/          # API NestJS (backend)
│   └── ui/           # React + Vite (frontend)
└── packages/
    └── shared-types/ # Types TypeScript partagés
```

### Stack technique

- **Backend** : NestJS (TypeScript)
- **Base de données** : PostgreSQL + PostGIS
- **ORM** : Drizzle ORM
- **UI** : React + Vite + DSFR
- **Package Manager** : pnpm (OBLIGATOIRE)
- **Tests** : Vitest

## Concepts clés

### Enrichissement

Le module d'enrichissement interroge une dizaine d'**APIs de données externes** et **12 bases locales** pour pré-remplir automatiquement les critères d'un site (mono ou multi-parcelle) :

- **Domaines** : Cadastre, Énergie, Réseau de chaleur, Transport, ITE fret, Urbanisme, Risques Naturels, Risques Technologiques, Pollution, Zonages, ENR/ZAER, Climat/ICU, QPV, Saturation réseau EnR, ZAE, GeoRisques brut
- **APIs externes** : IGN, BDNB, Enedis, GeoRisques (×16 endpoints, dont CASIAS pour la pollution), API Carto, ZAER WFS, data.gouv.fr...
- **12 bases locales** : Transport, BPE (commerces), Sites pollués ADEME, ITE fret, LOVAC (logements vacants), Zonage ABC, ICU (îlots de chaleur), Réseaux de chaleur, QPV (quartiers prioritaires), Zones de contrainte réseau EnR (Enedis/RTE), ZAE (zones d'activité économique), Parcelles des personnes morales (type de propriétaire présumé)
- **Multi-parcelle** : Support de 1 à 60 parcelles par site via l'API (20 sur la carte)
- **Cache 24h** : Optimisation des performances

### Évaluation de mutabilité

L'algorithme calcule un **indice de mutabilité 0-100%** pour **7 usages** possibles d'une friche :

1. Habitat & commerce de proximité (`residentiel`)
2. Équipement public (`equipements`)
3. Équipement culturel & touristique (`culture`)
4. Locaux d'activité (`tertiaire`)
5. Industrie (`industrie`)
6. Espace renaturé (`renaturation`)
7. Centrale photovoltaïque au sol (`photovoltaique`)

**Matrice** : 32 critères × 7 usages
**Fiabilité** : Indice 0-10 selon la complétude des données d'entrée (pondéré par poids des critères)

### Intégration

Mutafriches peut être intégré dans un site web via **iframe + postMessage** :

- Formulaire complet dans iframe
- Communication bidirectionnelle sécurisée
- Callback personnalisable
- Support HTML/React

## Liens utiles

- **Production** : https://mutafriches.beta.gouv.fr
- **Staging** : https://mutafriches.incubateur.ademe.dev
- **Documentation API (Swagger)** : https://mutafriches.beta.gouv.fr/api
- **Repository** : https://github.com/incubateur-ademe/mutafriches
- **Contact** : contact@mutafriches.beta.gouv.fr

## Développement

### Installation

```bash
# Cloner le projet
git clone https://github.com/incubateur-ademe/mutafriches.git
cd mutafriches

# Installer les dépendances (OBLIGATOIRE : pnpm)
pnpm install

# Démarrer en mode développement
pnpm run start:dev
```

### Commandes utiles

```bash
# Tests
pnpm run test              # Tests unitaires
pnpm run test:watch        # Tests en mode watch

# Qualité de code
pnpm run lint              # ESLint
pnpm run typecheck         # TypeScript

# Base de données
pnpm run db:generate       # Générer migrations Drizzle
pnpm run db:migrate        # Appliquer migrations
pnpm run db:studio         # Interface Drizzle Studio
```

## Règles de code

Voir [CLAUDE.md](../CLAUDE.md) pour les règles strictes :

- Typage TypeScript explicite obligatoire
- Pas d'emojis dans le code
- Accents français obligatoires
- Conventions de nommage NestJS

## Contribuer

1. Fork le projet
2. Créer une branche (`git checkout -b feature/ma-fonctionnalite`)
3. Commit avec messages conventionnels
4. Push et ouvrir une Pull Request

## Licence

Ce projet est sous licence MIT - voir le fichier LICENSE pour plus de détails.

---

**Version** : 2.0
**Dernière mise à jour** : 2026-03-11
**Projet** : Mutafriches - Beta.gouv / ADEME
