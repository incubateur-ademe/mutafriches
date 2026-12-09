# Mutafriches

## 📖 Description

Mutafriches est une application web qui remplace un fichier Excel pour analyser la mutabilité des friches urbaines. Elle calcule des indices de mutabilité sur 7 usages différents et fournit un indice de fiabilité selon la précision des critères d'entrée.

## 🏗️ Stack technique

### Backend

- **Framework** : NestJS (TypeScript)
- **Base de données** : PostgreSQL 16 + PostGIS + Drizzle ORM
- **Documentation API** : Swagger/OpenAPI

### Frontend

- **Framework** : React 19 + TypeScript
- **Build** : Vite
- **Routing** : React Router
- **Styles** : Tailwind CSS + DSFR (Système de Design de l'État)

### Outils

- **Tests** : Vitest
- **Package Manager** : pnpm
- **CI/CD** : GitHub Actions
- **Déploiement** : Scalingo

## 🏛️ Architecture

Le projet suit une architecture **monorepo** :

```
mutafriches/
├── apps/
│   ├── api/                    # API NestJS
│   │   ├── src/
│   │   │   ├── enrichissement/ # Enrichissement parcelles (APIs externes + bases locales)
│   │   │   ├── evaluation/     # Calcul mutabilité
│   │   │   ├── evenements/     # Tracking événements
│   │   │   ├── attributaire/   # Table attributaire publique par commune
│   │   │   ├── partenaires/    # Pages partenaires multisites et export CNIG
│   │   │   ├── cartofriches/   # Recherche des friches Cartofriches
│   │   │   ├── donnees-externes/ # Statut des imports, monitoring des APIs externes, sites témoins
│   │   │   ├── stats/          # Endpoint KPIs publics
│   │   │   ├── metabase/       # Intégration dashboard Metabase
│   │   │   ├── scripts/        # Imports de référentiels et scripts CLI
│   │   │   └── shared/         # Services, guards, database, utilitaires partagés
│   └── ui/                     # Application React
│       ├── src/
│       │   ├── features/       # Modules fonctionnels (home, qualification, resultats...)
│       │   ├── shared/         # Composants, hooks, services et utilitaires partagés
│       │   └── App.tsx         # Composant racine
│       └── vite.config.ts      # Configuration Vite
├── packages/
│   └── shared-types/           # Types TypeScript partagés
├── docs/                       # Documentation
│   ├── README.md               # Index général
│   ├── enrichissement.md       # Module enrichissement
│   ├── evaluation-mutabilite.md # Algorithme mutabilité
│   ├── matrice-scoring.md      # Matrice de scoring par critère et usage
│   └── integration/            # Guide intégration
```

### Modes de fonctionnement

#### Développement

- **API** : NestJS sur `http://localhost:3000`
- **UI** : Vite dev server sur `http://localhost:5173`
- Les deux serveurs tournent en parallèle avec hot-reload

#### Production

- **Serveur unique** : NestJS sert à la fois l'API et l'UI React compilée
- Routes API : `/api/*`, `/enrichissement`, `/evaluation/*`, `/evenements`, `/health`
- UI React : Toutes les autres routes servent le SPA

## 🚀 Installation

### Prérequis

- Node.js 24.x
- pnpm 10.x
- Docker & Docker Compose

### Démarrage rapide

```bash
# Cloner le projet
git clone https://github.com/incubateur-ademe/mutafriches.git
cd mutafriches

# Setup complet (env, dépendances, BDD, schéma)
pnpm setup

# Démarrer en mode développement (API + UI)
pnpm start:dev
```

> Le script `pnpm setup` copie le `.env.example`, installe les dépendances, démarre PostgreSQL via Docker et synchronise le schéma de base de données.

> **Installer depuis la racine du monorepo.** Depuis sa version 1.15, `@gouvfr/dsfr` contrôle à
> l'installation l'acceptation des modalités d'utilisation du DSFR, via le fichier `.dsfr.yml`
> qu'il cherche dans le répertoire d'où la commande est lancée (cf. ADR-0040). Un
> `cd apps/ui && pnpm install` échoue donc sur `[NO_YML]` ; utiliser `pnpm --filter ui …` depuis
> la racine.

**Accès :**

- UI React : **<http://localhost:5173>**
- API : **<http://localhost:3000>**
- Documentation Swagger : **<http://localhost:3000/api>**
- Drizzle Studio : **<http://localhost:4983>** (après `pnpm db:studio`)

## 🛠️ Scripts disponibles

### Développement

```bash
# Stack complète
pnpm start:dev              # Lance API + UI en développement
pnpm dev:api                # API uniquement (NestJS watch mode)
pnpm dev:ui                 # UI uniquement (Vite dev server)

# Build
pnpm build                  # Build shared-types + API + UI pour production

# Production
pnpm start                  # Lance l'app en production (après build)
```

### Base de données

```bash
pnpm db:start               # Démarrer PostgreSQL (Docker)
pnpm db:stop                # Arrêter PostgreSQL
pnpm db:reset               # Reset complet (supprime les données)
pnpm db:push                # Synchroniser le schéma
pnpm db:studio              # Interface graphique Drizzle Studio
pnpm db:restore             # Charger un dump dans la base locale (liste et confirmation)
pnpm db:bpe:import          # Commerces et services (BPE INSEE, cf. section dédiée)
pnpm db:transport-stops:import  # Arrêts de transport en commun (data.gouv)
pnpm db:ademe-sites:import  # Sites pollués ADEME
pnpm db:ite-fret:import     # Installations terminales embranchées fret (ITE, Cerema)
pnpm db:epci:import         # Découpage administratif (communes et EPCI)
pnpm db:lovac:import        # Référentiel LOVAC (logements vacants, annuel)
pnpm db:zonage-abc:import   # Référentiel zonage ABC (tension du logement, à chaque arrêté)
pnpm db:icu:import          # Référentiel îlots de chaleur urbain (ICU, à chaque millésime)
pnpm db:reseaux-chaleur:import  # Tracés des réseaux de chaleur (France Chaleur Urbaine, à chaque millésime)
pnpm db:qpv:import          # Référentiel quartiers prioritaires (QPV, à chaque arrêté)
pnpm db:zones-contrainte-enr:import  # Zones saturées réseau EnR (Enedis, mensuel — ADR-0046)
pnpm db:zae:import          # Zones d'activité économique (Cerema Fusac, annuel — ADR-0049)
pnpm db:import:all          # Tous les référentiels manquants (base locale neuve : build:nest d'abord — ADR-0050)
pnpm attributaire:peupler   # Table attributaire depuis la base (--commune=77305, --dry-run ; build:nest d'abord — ADR-0053)
pnpm integrateurs:lister    # Registre des intégrateurs déclarés (build:nest d'abord — ADR-0055)
pnpm integrateurs:publier <id> <slug|identifiant>  # Activer une page personnalisée ou une iframe
pnpm integrateurs:revoquer <id>   # Couper l'accès d'un domaine (reactiver pour le rétablir)
```

Le conteneur PostgreSQL ne publie son port que sur `127.0.0.1` : la base locale, qui peut contenir
un dump de production, n'est pas joignable depuis le réseau (wifi public, coworking).

Les dumps restent hors du dépôt : indiquer leur dossier dans `apps/api/.env` (`DB_BACKUP_DIR`),
cf. [`docs/ops/db-local.md`](./docs/ops/db-local.md).

### Contact multisites (calendrier de rendez-vous)

La modale de contact, ouverte par « Échanger avec l'équipe Mutafriches » (page résultats), embarque le **calendrier de rendez-vous de l'incubateur ADEME** (instance Cal.com
`rdv.incubateur.ademe.fr`) en iframe (cf. ADR-0020 et ADR-0056). Aucune donnée nominative n'est collectée ni stockée, et l'application
n'envoie plus d'e-mails transactionnels.

L'URL du calendrier est configurable côté UI via `VITE_CALENDRIER_RDV_URL` (défaut : calendrier de l'équipe,
voir `apps/ui/.env.example`).

### Qualité de code & Tests

```bash
pnpm lint                   # Linter ESLint
pnpm format                 # Formatter Prettier
pnpm typecheck              # Vérification TypeScript
pnpm test                   # Tests unitaires (Vitest), puis tests des scripts de workflow
pnpm test:workflows         # Tests du script d'alerte des sources externes (node --test)
pnpm test:watch             # Tests en mode watch
pnpm validate               # Tout vérifier (format + lint + typecheck + test)
```

## 🌐 API Routes disponibles

| Route | Méthode | Description |
|-------|---------|-------------|
| `/api` | GET | Documentation Swagger |
| `/health` | GET | Healthcheck de l'API |
| `/enrichissement` | POST | Enrichir une parcelle (APIs externes + bases locales) |
| `/evaluation/calculer` | POST | Calculer la mutabilité |
| `/evaluation/:id` | GET | Récupérer une évaluation |
| `/evaluation/metadata` | GET | Métadonnées (enums) |
| `/evaluation/algorithme/versions` | GET | Versions de l'algorithme, de la plus ancienne à la courante |
| `/evaluation/comparer` | POST | Comparer les résultats d'un site entre plusieurs versions de l'algorithme |
| `/evenements` | POST | Tracker un événement |
| `/api/partenaires` | GET | Liste des partenaires et de leurs sites |
| `/api/partenaires/:slug` | GET | Un partenaire et ses sites |
| `/api/partenaires/:slug/sites` | POST | Ajouter un site à un partenaire (enrichi puis enregistré) |
| `/api/partenaires/:slug/sites/:id` | PATCH | Renommer un site partenaire |
| `/api/partenaires/:slug/export` | POST | Export CNIG Friches de tous les sites d'un partenaire (CSV ou GeoJSON) |
| `/api/cartofriches/recherche` | GET | Friche Cartofriches d'un identifiant cadastral |
| `/api/cartofriches/commune` | GET | Friches Cartofriches d'une commune, avec leurs emprises |
| `/api/integrateurs/declarations` | POST | Déclarer une utilisation (API, QGIS, page personnalisée, iframe) : domaine API ou QGIS autorisé à l'envoi |
| `/api/attributaire/sites?codeInsee=` | GET | Table attributaire publique d'une commune : sites évalués ou partenaires, critères et mutabilité (JSON ou GeoJSON) |
| `/api/stats` | GET | KPI public principal, format incubateur (objet `StatOutput` unique) |
| `/api/stats/all` | GET | Tous les KPI publics (tableau de `StatOutput`, dashboard interne) |
| `/api/stats/sites-evalues` | GET | Nombre de sites distincts analysés, hors cache et démonstration (compteur de la page d'accueil) |
| `/api/metabase/embed-url` | GET | URL d'embedding dashboard Metabase |
| `/api/donnees-externes/imports` | GET | Statut des imports de référentiels |
| `/api/donnees-externes/apis` | GET | Dernier état du monitoring des APIs externes (sondes par route, taux d'échec réel des sources sur 24 h) |
| `/api/donnees-externes/apis/refresh` | POST | Relancer le monitoring des APIs externes (jeton `X-Refresh-Token`, cron quotidien qui ouvre une issue par source en panne) |
| `/api/donnees-externes/sites-temoins` | GET | Parcelles témoins du monitoring et valeurs attendues |
| `/api/donnees-externes/sites-temoins/:cle/verification` | POST | Rejouer l'enrichissement d'un site témoin, sans cache ni écriture (jeton `X-Refresh-Token`) |
| `/api/conservation/identifiants-visiteurs/purge` | POST | Effacer les identifiants visiteurs de plus de 25 mois (jeton `X-Refresh-Token`, cron quotidien) |

## 🎨 Interface utilisateur

### Parcours utilisateur

1. **Landing** : Page d'accueil avec présentation du service
2. **Géolocalisation** : Sélection parcelle via carte interactive
3. **Formulaire** : Saisie des critères par étapes
4. **Résultats** : Visualisation des indices de mutabilité
5. **Contact** : Mise en relation avec les porteurs de projets

### Design System

L'application utilise deux systèmes de design complémentaires :

- **DSFR** : Pour les composants institutionnels (formulaires, boutons)
- **Tailwind CSS** : Pour les styles custom et la mise en page

## 🚀 Déploiement sur Scalingo

### Configuration

Le déploiement sur Scalingo utilise une architecture monolithique où NestJS sert l'API et l'UI :

```json
// package.json
{
  "scripts": {
    "scalingo-postbuild": "pnpm install --frozen-lockfile && pnpm --filter shared-types build && pnpm --filter api build",
    "start": "node apps/api/dist/src/main"
  }
}
```

### Variables d'environnement

```env
NODE_ENV=production
PORT=<fourni par Scalingo>
SCALINGO_POSTGRESQL_URL=<fourni par addon PostgreSQL>
```

`DUREE_CONSERVATION_VISITEUR_MOIS` (optionnelle, 25 par défaut et au plus) raccourcit la durée
au-delà de laquelle l'identifiant visiteur est effacé de la base (ADR-0057).

### Build et déploiement

1. **Build** : Scalingo exécute `scalingo-postbuild`
   - Compile shared-types puis l'API NestJS → `apps/api/dist/`
   - L'UI React est compilée dans le build API → `dist-ui/`

2. **Runtime** : NestJS sert :
   - Routes API sur `/api/*`, `/enrichissement`, `/evaluation/*`, `/evenements`
   - UI React sur toutes les autres routes

```bash
# Déployer sur Scalingo
git push scalingo main
```

### Bypass de pnpm au runtime (pnpm ≥ 10.16)

> ⚠️ Ne pas réintroduire d'appel `pnpm` dans le `Procfile`.

À partir de pnpm 10.16, chaque invocation `pnpm <x>` lance un `runDepsStatusCheck` au boot
du conteneur. Le packaging du slug Scalingo casse les hardlinks du store pnpm : pnpm croit
détecter une divergence de `node_modules`, tente de le purger sans TTY et plante
(`ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`, ou `SIGKILL` au timeout de boot). Réf
[pnpm#9966](https://github.com/pnpm/pnpm/issues/9966).

Conséquence : **le runtime n'appelle jamais pnpm**.

- `Procfile` → `web: node apps/api/dist/src/main` (Node direct) et
  `postdeploy: cd apps/api && ./node_modules/.bin/drizzle-kit migrate && node dist/src/scripts/import-all.js`
  (shim `.bin` direct, jamais préfixé par `node` — c'est un script shell ; `import-all` importe
  les référentiels dont la table est vide, ADR-0050). `drizzle-kit` est en **dependencies**
  d'`apps/api` pour survivre au prune des `devDependencies`.
- `pnpm-workspace.yaml` → `confirmModulesPurge: false` sécurise les one-shot
  `scalingo run pnpm …`, et `allowBuilds: { … : false }` évite que pnpm ≥ 11 ne bloque
  `pnpm install` (build Scalingo) sur `ERR_PNPM_IGNORED_BUILDS`.

Le **build** (`scalingo-postbuild`) utilise toujours pnpm — seul le runtime est concerné.

## 📊 Tracking Événements

Système de tracking léger pour mesurer l'engagement utilisateur :

- Événements frontend uniquement (depuis Mutafriches UI)
- Pas de tracking intégrateurs (Benefriches, etc.)
- Endpoint : `POST /evenements`
- Guard : `OriginGuard` (whitelist origines Mutafriches)

**Événements trackés** :
- Étapes formulaire (progression, abandon)
- Actions utilisateur (enrichissement, calcul)
- Téléchargements de résultats

**Identifiant visiteur** : renouvelé dans le navigateur 13 mois après sa création, effacé de la
base au-delà de 25 mois par le workflow quotidien `purge-identifiants-visiteurs.yml` (plafonds
CNIL, ADR-0057). Détails : [`docs/analytics-tracking.md`](docs/analytics-tracking.md).

**Matomo** (`stats.beta.gouv.fr`) : trafic seulement (pages vues, provenance, appareils), sans
cookie et sans événement, coupé dans une iframe (ADR-0058). Les événements restent ci-dessus et se
lisent dans Metabase. Variables UI, figées au build et posées en production seulement :
`VITE_MATOMO_URL`, `VITE_MATOMO_SITE_ID` ; `VITE_DEBUG_MATOMO=true` trace les pages vues en console
sans rien envoyer.

## 📚 Documentation

Documentation complète dans le dossier [`docs/`](./docs/) :

- **[Index Général](./docs/README.md)** - Vue d'ensemble et navigation
- **[Module Enrichissement](./docs/enrichissement.md)** - Domaines, APIs externes et bases locales, règles de gestion
- **[Algorithme d'Évaluation](./docs/evaluation-mutabilite.md)** - Matrice 32×7, calcul mutabilité
- **[Matrice de scoring](./docs/matrice-scoring.md)** - Score de chaque réponse par usage, critères excluants
- **[Table attributaire](./docs/table-attributaire.md)** - Sites qualifiés par commune, route publique et peuplement
- **[Guide d'Intégration](./docs/integration/README.md)** - Iframe + PostMessage
- **[Vulnérabilités de dépendances](./docs/security/vulnerabilites-acceptees.md)** - Suivi `pnpm audit` et justifications d'acceptation
- **[Ops](./docs/ops/README.md)** - Scalingo (logs, psql en lecture), restauration de dump en local, [issues d'alerte des sources externes](./docs/ops/monitoring-sources-externes.md)

---

## 🔌 Intégration dans vos applications

Mutafriches peut être intégré facilement dans vos applications existantes via iframe. Deux modes d'intégration sont disponibles :

### Intégration simple (HTML/JavaScript)

Pour une intégration rapide dans n'importe quel site web :

```html
<iframe
  src="https://mutafriches.beta.gouv.fr/iframe?integrator=demo"
  width="100%"
  height="900">
</iframe>
```

### Intégration avancée (React, Vue, etc.)

Pour une intégration avec communication bidirectionnelle via PostMessage, permettant de récupérer les résultats d'analyse dans votre application.

### 📖 Documentation complète et exemples

- **[Guide d'intégration](./docs/integration/README.md)** - Vue d'ensemble des méthodes d'intégration
- **[Exemple HTML/JavaScript](./docs/integration/html/)** - Intégration simple avec vanilla JS
- **[Exemple React](./docs/integration/react/)** - Composant React avec hook personnalisé

### Paramètres d'intégration

| Paramètre | Description | Requis |
|-----------|-------------|---------|
| `integrator` | Identifiant unique de votre organisation | ✅ |
| `callbackUrl` | URL de retour après analyse | ❌ |
| `callbackLabel` | Texte personnalisé du bouton de retour | ❌ |

**Exemple complet** :

```
https://mutafriches.beta.gouv.fr/iframe?integrator=benefriches&callbackUrl=https://benefriches.ademe.fr&callbackLabel=Retour+vers+Benefriches
```

### Liens trackés (analytics)

Pour suivre une campagne (usage externe de Mutafriches sans iframe), utiliser le paramètre `mtm_campaign`, lu par Matomo et par Metabase (colonne `ref`) :

```
https://mutafriches.beta.gouv.fr/?mtm_campaign=<campagne>
```

Remplacer `<campagne>` par un nom sans espace ni accent. Les liens `?ref=` et `?source=` déjà diffusés restent pris en compte (détail : `docs/analytics-tracking.md`).

Les intégrateurs API et QGIS se déclarent eux-mêmes (table `integrateurs`, ADR-0055) ; les intégrateurs iframe sont dans le registre `INTEGRATEURS_IFRAME` (voir `CLAUDE.md`).

---

## 📊 Import des données BPE (Base Permanente des Équipements)

Les données BPE de l'INSEE sont utilisées pour calculer la proximité des transports et commerces.

### Données importées

- **15 codes équipements** : gares (E107-E109), commerces alimentaires (B104-B207), services (A203, A206-A208, D307)
- **182K enregistrements** géolocalisés (filtrage de 2.8M → 182K, réduction 99%)

### Scripts disponibles

```bash
# Depuis apps/api

# 1. Filtrer le fichier BPE brut (si besoin de régénérer)
pnpm db:bpe:filter

# 2. Importer en base de données
pnpm db:bpe:import
```

### Prérequis

- PostGIS activé sur la base
- Migration `0007_create_raw_bpe_tables.sql` appliquée
- Fichier `data/bpe-filtered.csv` présent (committé dans le repo)

### Activer PostGIS

**Local (Docker)** : utiliser l'image `postgis/postgis:16-3.4` dans docker-compose.yml

**Staging/Production (Scalingo)** :

```bash
# Staging
scalingo -a mutafriches-preprod --region osc-fr1 pgsql-console
CREATE EXTENSION IF NOT EXISTS postgis;
SELECT PostGIS_Version();
\q

# Production
scalingo -a mutafriches --region osc-secnum-fr1 pgsql-console
CREATE EXTENSION IF NOT EXISTS postgis;
SELECT PostGIS_Version();
\q
```

### Importer sur Scalingo

```bash
# Staging
scalingo -a mutafriches-preprod --region osc-fr1 run "pnpm --filter api db:bpe:import"

# Production
scalingo -a mutafriches --region osc-secnum-fr1 run "pnpm --filter api db:bpe:import"
```

### Régénérer le fichier filtré

1. Télécharger le ZIP BPE depuis <https://www.insee.fr/fr/statistiques/8217537>
2. Dézipper dans `apps/api/data/raw/bpe24.csv` (gitignored)
3. Lancer `pnpm db:bpe:filter`

---

## 🔗 Liens utiles

- **Production** : https://mutafriches.beta.gouv.fr
- **Staging** : https://mutafriches.incubateur.ademe.dev
- **Documentation API (Swagger)** : https://mutafriches.beta.gouv.fr/api
- **Repository** : https://github.com/incubateur-ademe/mutafriches
- **Contact** : contact@mutafriches.beta.gouv.fr

---

**Version** : 1.6.0
**Dernière mise à jour** : 2026-03-11
**Projet** : Mutafriches - Beta.gouv / ADEME
