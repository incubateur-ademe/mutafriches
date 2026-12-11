# Mutafriches - Instructions pour Claude Code

## Description du projet

Mutafriches est une API NestJS qui remplace un fichier Excel pour analyser la mutabilité des friches urbaines. Elle calcule des indices de mutabilité sur 7 usages différents et fournit un indice de fiabilité selon la précision des critères d'entrée.

Projet Beta.gouv / gouvernement français.

## Stack technique

- **Backend** : NestJS (TypeScript)
- **Base de données** : PostgreSQL avec PostGIS (données spatiales)
- **ORM** : Drizzle ORM
- **UI** : App react avec vite avec DSFR (Design System de l'État)
- **Package Manager** : pnpm (OBLIGATOIRE, jamais npm ou yarn)
- **Tests** : Vitest
- **Monorepo** : Structure avec apps/api, apps/ui, packages/shared-types

## Règles de code STRICTES

### 1. TypeScript - Typage explicite obligatoire

```typescript
// INTERDIT - génère @typescript-eslint/no-unsafe-assignment
const result = someApiCall();
const value = result.data;

// OBLIGATOIRE - cast explicite
const result = someApiCall() as ApiResponse<MyData>;
const value = result.data as MyData;
```

- TOUJOURS typer les paramètres et retours de fonction
- TOUJOURS utiliser `as Type` lors d'assignations depuis `any` ou `unknown`
- JAMAIS utiliser `any` sans cast explicite
- TOUJOURS importer les types nécessaires

### 2. Pas d'emojis/icônes dans le code

```typescript
// INTERDIT
console.log(`🏢 Intégrateurs: ${integrators.length}`);

// CORRECT
console.log(`Intégrateurs: ${integrators.length}`);
```

### 3. Accents français OBLIGATOIRES

Le code et les commentaires doivent respecter l'orthographe française avec tous les accents appropriés :

```typescript
// INTERDIT - accents manquants
const message = "Donnees recuperees avec succes";
// Configuration des etapes de qualification

// OBLIGATOIRE - accents corrects
const message = "Données récupérées avec succès";
// Configuration des étapes de qualification
```

**Accents courants à respecter :**

- **é** : données, récupéré, étape, créé, sélectionner, résultat, fiabilité, qualité
- **è** : critère, accès, précédent, problème, système
- **ê** : être, fenêtre, requête
- **à** : à (préposition), déjà, voilà
- **ô** : contrôle, bientôt, côté
- **ç** : français, façon, reçu
- **î** : maîtrise, connaître

Cette règle s'applique à :

- Tous les textes affichés à l'utilisateur (labels, messages, boutons)
- Les commentaires dans le code
- Les messages d'erreur
- Les tooltips et placeholders

### 4. Conventions de nommage

- Services : `*.service.ts`
- Controllers : `*.controller.ts`
- DTOs : `*.dto.ts`
- Entités : `*.entity.ts`
- Tests : `*.spec.ts`
- Calculateurs : `*.calculator.ts`

### 5. Commentaires : simples et brefs

Les commentaires doivent être **courts** et n'expliquer que le **pourquoi** (jamais le quoi évident).

```typescript
// INTERDIT - verbeux, paraphrase le code, multi-lignes inutiles
/**
 * Cette fonction prend en entrée un Site déjà enrichi et applique
 * successivement toutes les règles de scoring de la matrice 30×7
 * pour produire en sortie un objet contenant les indices de mutabilité
 * pour chacun des 7 usages possibles.
 */
export function calculer(site: Site): MutabiliteResult { ... }

// CORRECT - bref, va à l'essentiel
// Calcule les indices des 7 usages. Matrice : algorithme/algorithme.config.ts
export function calculer(site: Site): MutabiliteResult { ... }
```

Règles :

- Pas de commentaires qui paraphrasent le code (le code est déjà lisible).
- Pas de docblocks JSDoc longs sauf si la fonction a une sémantique non évidente.
- Un commentaire d'une ligne suffit dans 90 % des cas.
- Préférer un nom de variable/fonction explicite à un commentaire d'explication.
- Référencer la source (chemin de fichier, version d'algorithme, ticket) en une ligne, pas en paragraphe.

### 6. CSS : DSFR + Tailwind, pas de CSS custom

Pour toute UI (`apps/ui/`), **ordre de priorité strict** :

1. **DSFR** (`@gouvfr/dsfr` 1.14+) — classes `fr-*`, composants documentés sur [systeme-de-design.gouv.fr](https://www.systeme-de-design.gouv.fr/). C'est le défaut absolu pour layout, formulaires, boutons, badges, alertes, etc.
2. **Tailwind CSS** (v4) — uniquement pour les ajustements utilitaires que le DSFR ne couvre pas (espacements fins, grille spécifique, responsive ponctuel).
3. **CSS custom** (fichier `.css` dédié ou inline) — **uniquement** si DSFR + Tailwind ne suffisent pas, et **après avoir justifié** dans un commentaire pourquoi.

```tsx
// CORRECT — DSFR pour la structure, Tailwind pour le détail
<div className="fr-card fr-card--shadow flex items-center gap-2">
  <span className="fr-badge fr-badge--success">Mutabilité élevée</span>
</div>

// INTERDIT — CSS inline alors qu'une classe DSFR existe
<div style={{ padding: 16, border: "1px solid #ddd" }}>...</div>

// TOLÉRÉ — uniquement si justifié
<div
  className="fr-grid-row"
  // Hauteur min imposée par la maquette de la carte interactive, non couverte par DSFR
  style={{ minHeight: "320px" }}
>
```

Règles :

- Ne jamais réinventer un composant DSFR existant (callout, alert, accordion, badge, etc.).
- En cas de doute, chercher d'abord dans la doc DSFR avant d'écrire du Tailwind.
- Si une override de style DSFR est nécessaire, utiliser `mt-0!` (Tailwind v4 important, syntaxe suffixe) plutôt qu'un fichier CSS séparé.
- Pas de framework UI tiers (Material UI, Chakra, etc.) — la conformité Beta.gouv impose DSFR.

## Workflow obligatoire

### Découpage et livraison d'une feature

Pour **chaque feature identifiée** (un groupe cohérent de modifications, typiquement une nouvelle conversation) :

- **Créer une branche dédiée** avant tout commit, systématiquement (`feat/<slug>`, `fix/<slug>`, `chore/<slug>`…). **JAMAIS de commit directement sur `main`** : si la branche courante est `main`, créer et basculer sur une branche dédiée (`git checkout -b <type>/<slug>`) avant le premier commit. `main` ne reçoit des changements que par merge de PR.
- **Découper en commits** atomiques et cohérents, **systématiquement** (un commit = une étape qui laisse `pnpm validate` vert). Ne JAMAIS livrer une feature en un commit fourre-tout : séparer au minimum le code de la documentation (ADR, README, doc des sources) et le bump de version. Annoncer le découpage proposé avant de committer.
- **Réutiliser / mutualiser** le code existant dès que possible plutôt que de dupliquer (composants, services, types partagés).
- **Justifier les choix** : dans la description des commits (le pourquoi), et via un ADR (`/adr`) si le choix est architecturalement significatif.
- **Auditer les vulnérabilités** (voir section dédiée) : lancer `pnpm audit` sur toute feature qui touche aux dépendances.
- **Vérifier le `README.md`** : à chaque feature, contrôler si le README doit être mis à jour (nouvelle commande, nouvelle source de données, changement d'installation/déploiement, nouvelle route). Ne le modifier que si un élément documenté a réellement changé — pas de doc superflue.
- **Enregistrer tout nouvel import** : une source importée en base (`db:xxx:import`) exige une entrée dans `IMPORT_DATASETS` (`apps/api/src/donnees-externes/imports.registry.ts` : table, script, origine `fichier`/`reseau`), **dans le même commit**. Sans elle, `import-all` ne la lance jamais au déploiement et `imports.registry.spec.ts` casse (ADR-0050).
- **Vérifier la doc des sources de données** : si la feature ajoute, retire ou modifie une source d'enrichissement (nouvelle API/base, changement des champs récupérés ou de leur traitement), mettre à jour `SOURCES_DONNEES` (`packages/shared-types/src/documentation/sources-donnees.data.ts`) **dans le même commit**, puis régénérer le Markdown avec `pnpm docs:sources:gen` (rebuild `shared-types` au préalable). La page UI `/documentation-donnees` et l'export PDF en découlent automatiquement (source de vérité unique, cf. ADR-0026) — ne jamais éditer le `.md` à la main.
- **Mettre à jour la documentation à CHAQUE feature, systématiquement** : avant de clore, parcourir la grille ci-dessous et, pour chaque ligne touchée, mettre à jour le fichier **dans le même commit que le code** (ou dans un commit `docs` de la même branche). Une doc qui ne reflète pas le code est un bug, au même titre qu'un test rouge. Si rien n'est à changer, le dire explicitement en fin de feature plutôt que de l'omettre.

  | Si la feature touche… | Mettre à jour |
  |---|---|
  | Une source d'enrichissement (API, référentiel `raw_*`, champ du DTO) | `docs/enrichissement.md` (domaine concerné, « Champs enrichis », « Bases Locales », DTO de sortie, flow), `SOURCES_DONNEES` + `pnpm docs:sources:gen`, `docs/README.md` (décompte des bases locales), `IMPORT_DATASETS` ; `docs-enrichissement.spec.ts` casse si le tableau « Bases Locales » ou un décompte « N bases locales » diverge du registre |
  | Un critère, un poids, une règle de scoring ou d'exclusion | Les quatre fichiers « Documentation OBLIGATOIRE » de la section algorithme (dont `docs/matrice-scoring.md`), plus `docs/export-cnig.md` si un attribut CNIG change |
  | Une route, un DTO d'entrée/sortie ou un guard | `README.md` (tableau des routes), `docs/integration/README.md`, `docs/acces-api-integrateur.md`, la page publique `/documentation-integration` (`apps/ui/src/features/documentation/components/DocumentationApi.tsx`) si la route est ouverte aux intégrateurs, et le DTO Swagger de sortie |
  | La table attributaire (colonnes, règles d'alimentation, route `GET /api/attributaire/sites`) | `docs/table-attributaire.md`, la référence de la route dans `docs/integration/README.md`, `DocumentationApi.tsx`, ADR-0053 si une règle change |
  | Une route appelée par un adapter (ajoutée, renommée, retirée) | Sa sonde dans `API_MONITORING_ENTRIES` (`apps/api/src/donnees-externes/api-monitoring.config.ts`), **dans le même commit** : `api-monitoring.config.spec.ts` casse sinon (ADR-0062, `docs/ops/monitoring-sources-externes.md`) |
  | Un événement de tracking | `docs/analytics-tracking.md` (les événements vivent dans `evenements_utilisateur` et Metabase ; Matomo n'en reçoit aucun, ADR-0058) |
  | Une commande, un script ou une variable d'environnement | `README.md`, section « Commandes courantes » et « Variables d'environnement » de ce fichier |
  | Un choix d'architecture | ADR dans `docs/adr/` (voir « ADR automatique ») |
  | Un partenaire | `docs/ajout-partenaire.md` |
  | Un compte, un décompte ou une version cité dans la doc (nombre de critères, de domaines, de bases locales, version d'algo) | Tous les fichiers qui le citent : `grep` le chiffre avant de conclure, ne jamais corriger un seul fichier |
  | Une colonne, une valeur ou un événement lu par une carte Metabase | Demander à l'utilisateur s'il faut mettre Metabase à jour (voir « Metabase : demander la mise à jour des statistiques ») |

  Les chiffres écrits en dur dans la doc (« 11 bases locales ») sont la cause principale de dérive : les recompter à chaque feature, ou les remplacer par une formulation sans chiffre.
- **Proposer à l'utilisateur des tests manuels E2E côté UI** à réaliser lui-même, **systématiquement** en fin de feature : un parcours pas à pas, numéroté, couvrant le comportement attendu et les cas limites. Signaler les pièges qui fausseraient le test (cache d'enrichissement ou d'évaluation à purger, import de référentiel à rejouer, données de démo). Ne jamais clore une feature sans cette liste.
- **Donner l'ADRESSE POSTALE, l'identifiant cadastral et le NUMÉRO DE PARCELLE À CLIQUER** pour chaque site de test. Le parcours commence par une recherche d'adresse sur la carte (`/analyser`) : un identifiant cadastral seul ne permet pas de retrouver la parcelle dans l'UI. Vérifier que l'adresse tombe bien DANS la parcelle visée — `https://api-adresse.data.gouv.fr/reverse/?lat=&lon=` depuis le centroïde donne l'adresse, et un test point-dans-polygone sur la géométrie apicarto confirme la correspondance. Le « numéro de parcelle à cliquer » est les 4 derniers chiffres de l'identifiant (`AK0118` → **0118**), tel qu'affiché sur la carte : après la recherche d'adresse, la carte s'ouvre sur plusieurs parcelles voisines, et c'est ce numéro qui dit laquelle sélectionner avant « Analyser ce site » (pour un site multi-parcelle, lister chaque numéro à cliquer). Le préciser pour chaque cas, y compris quand la parcelle voisine de la bonne a un numéro proche. Exemple : `49020000AK0118` = **19 rue Georges Morel, 49070 Beaucouzé**, parcelle **0118** (7 193 m², réseau de chaleur à 57 m).
- **Demander s'il faut mettre à jour Metabase**, **systématiquement** en fin de feature, à côté des tests manuels : indiquer « Impact Metabase : cartes concernées » ou « aucun impact », et ne rien modifier dans Metabase sans accord explicite (voir « Metabase : demander la mise à jour des statistiques »).
- **Tracer ce qui est écarté** : un sujet écarté d'une PR (retour de revue hors périmètre, arbitrage en attente, rattrapage à mesurer d'abord) va dans `docs/SUJETS-A-TRAITER.md`, avec son préalable ; l'entrée est retirée par la PR qui le traite.
- **Proposer un titre et un descriptif de PR**, **systématiquement** en fin de feature, prêts à copier-coller : un titre en Conventional Commits (sous 70 caractères) et un descriptif de quelques phrases — le problème, la solution retenue, le pourquoi. Pas de listes à rallonge ni de recopie du diff. Ne créer ni pousser la PR que sur demande explicite (cf. règle de commit).

### Vérification post-implémentation

Après toute implémentation ou modification de code, TOUJOURS lancer la vérification complète :

```bash
pnpm format && pnpm lint && pnpm typecheck && pnpm test
```

Si des erreurs apparaissent, les corriger immédiatement et relancer jusqu'à ce que tout passe. Ne JAMAIS considérer une tâche comme terminée sans cette vérification.

### Metabase : demander la mise à jour des statistiques

Metabase lit directement la base de production et des valeurs écrites en dur dans des requêtes SQL. Une évolution du code peut donc fausser un chiffre **sans qu'aucun test ne casse** (jointure qui multiplie les lignes, libellé d'usage obsolète, statut qui n'existe plus, intégrateur API invisible).

**À chaque feature, évolution du code, migration ou changement de donnée**, évaluer l'impact sur Metabase et **demander à l'utilisateur s'il faut le mettre à jour**. Ne jamais modifier une carte, un dashboard ou une description sans son accord explicite.

Déclencheurs (liste non exhaustive) :

- **Schéma** : table, colonne, enum ou valeur d'enum ajoutée, renommée ou retirée (migration Drizzle) ; changement du contenu de `site_id` (parcelles jointes par virgules), `integrateur`, `source_utilisation` (`API_DIRECTE`, `PREFETCH`…), `statut`, `evaluation_source_id`, `enrichissement_source_id`.
- **Tracking** : événement ajouté, retiré ou renommé, ou dont `donnees` change ; parcours qui n'émet plus un événement (l'API directe n'en émet aucun).
- **Algorithme** : nouvelle version, critère, poids ou libellé d'usage (poids et libellés sont en dur dans des cartes ; les scores de plusieurs versions se mélangent).
- **Intégrateurs et partenaires** : nouvel intégrateur (hôte d'`Origin`) ou page partenaire. Les classements par canal et par famille sont en dur dans les cartes, et un nouvel intégrateur tombe dans « Autre ».
- **Enregistrement** : cache 24 h, pré-chauffe, guards, environnement (preprod ou prod), tout ce qui change ce qui est écrit dans `evaluations`, `enrichissements` ou `evenements_utilisateur`.
- **Contenu JSON lu par une carte** : `donnees_enrichissement`, `donnees_complementaires`, `resultats`.

Préparer la proposition :

1. Chercher les cartes impactées (MCP Metabase `search` et `read_resource`, ou la colonne ou la valeur dans leur SQL) dans les dashboards interne (9), public (13) et V2 (15).
2. Pour chaque carte : id, ce qui change, correction proposée, chiffre avant et après quand il se mesure en lecture seule (`execute_sql`).
3. Après accord seulement : modifier, exécuter chaque carte (aucune erreur, ordre de grandeur cohérent), saisir la description (ce que ça mesure, périmètre, limite).

Règles dans les requêtes :

- **Périmètre commun** : `evaluations` hors cache et démonstration (`evaluation_source_id IS NULL AND COALESCE(integrateur, '') NOT IN ('demo', 'mutafriches')`) ; `enrichissements` en plus hors robot (`source_utilisation IS DISTINCT FROM 'PREFETCH'`) ; événements hors démonstration.
- Ne jamais joindre `evaluations.site_id` à `enrichissements.identifiant_cadastral` (multi-parcelle, lignes multipliées). Usage humain : compter les événements ; API directe : compter les tables.
- Libellés de l'interface (`USAGE_LABELS`, `packages/shared-types`), jamais les clés techniques.
- **Dashboard 13 public** (embed signé de `/statistiques` et lien public) : tout titre, texte et description est lisible par n'importe qui, sans note interne. Ne jamais supprimer ni recréer un onglet : leurs ids sont en dur dans `metabase.service.ts`.
- Avant de modifier une question, vérifier ses dashboards : certaines sont partagées (la carte 78 appartient au dashboard 3).

### Audit de sécurité des dépendances

À **chaque feature** (groupe de commits) qui ajoute, met à jour ou remplace une dépendance, vérifier les vulnérabilités :

```bash
pnpm audit              # Toutes les dépendances
pnpm audit --prod       # Isole le périmètre runtime (hors devDependencies)
```

- Toute vulnérabilité **nouvelle ou acceptée** doit être tracée dans `docs/security/vulnerabilites-acceptees.md` avec : sévérité, paquet et chemin transitif, et **justification d'acceptation** (faux positif, non exploitable dans notre contexte) **ou plan de correction** (version cible, échéance).
- Ne PAS accepter silencieusement une vulnérabilité : soit elle est corrigée (bump), soit elle est tracée avec justification.
- Créer le fichier de suivi s'il n'existe pas encore, en suivant ce format.

### Version de l'application

Quand une **feature est terminée et vérifiée**, il est recommandé d'incrémenter la version de l'application dans le `package.json` racine via un **commit dédié** (séparé du commit de la feature).

- Versionnage **SemVer** : `feat` → bump **mineur** (`1.11.0` → `1.12.0`), `fix` → bump **patch** (`1.11.0` → `1.11.1`), changement cassant → bump **majeur**.
- Seul le `package.json` racine porte la version (les sous-packages n'en ont pas).
- Commit dédié : `chore(release): vX.Y.Z`.
- Ne PAS confondre avec le versionnage de l'algorithme de mutabilité (voir section dédiée), qui est indépendant.

### ADR automatique

Quand une tâche implique un **choix architectural significatif**, créer automatiquement un ADR dans `docs/adr/` via le skill `/adr`. Déclencheurs :

- Ajout ou remplacement d'une dépendance majeure
- Nouveau pattern de code (nouveau type de service, nouvelle convention)
- Changement d'infrastructure ou de déploiement
- Choix entre plusieurs approches avec des compromis

Ne PAS créer d'ADR pour les corrections de bugs, refactorings mineurs ou fonctionnalités qui suivent un pattern existant.

### Commits : simples et conventionnels

Suivre **Conventional Commits** : un titre court, une seule ligne de description.

Format :

```
<type>(<scope?>): <titre court à l'impératif>

<description en une seule ligne, le pourquoi plus que le quoi>
```

**Types courants** : `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `style`, `perf`, `build`, `ci`.

**Exemples** :

```
feat(algo): publication v1.10 avec correction matrice ZAER

Corrige les scores ZAER pour le photovoltaïque suite à validation avec la formule Excel de référence.
```

```
fix(enrichissement): timeout API GéoRisques porté à 15s

Les requêtes RGA sur certaines communes dépassaient les 10s par défaut et déclenchaient des sources échouées non justifiées.
```

```
docs(adr): justifie le passage à Drizzle ORM

Tradeoffs vs TypeORM et raisons du choix pour le contexte PostGIS.
```

Règles :

- Titre **sous 70 caractères**, à l'impératif, en minuscules.
- **Une seule ligne** de description (pas de listes à puces, pas de paragraphes).
- Préférer le **pourquoi** au quoi (le diff montre déjà le quoi).
- **Aucune mention d'auteur ou de co-auteur** dans le corps du commit (pas de `Co-Authored-By`, pas de `Generated with`, etc.). L'auteur git suffit.
- Committer uniquement à la demande explicite de l'utilisateur.
- **Ne jamais `git push` de sa propre initiative.** Pousser et ouvrir la PR uniquement sur demande explicite de l'utilisateur. Le push reste soumis à confirmation par la règle `ask` de `.claude/settings.json`, y compris en mode auto. Sans demande, se limiter au commit local.
- **Push forcé : jamais sur `main`.** Sur une autre branche, il n'est admis que pour publier un rebase que l'utilisateur a validé : pousser alors avec `--force-with-lease`, puis vérifier que les commits restent signés. Dans tout autre cas, pas de `--force`.

### Compaction du contexte

Lors de la compaction automatique ou manuelle (`/compact`), TOUJOURS préserver :
- La liste des fichiers modifiés dans la session
- Les commandes de test et vérification à relancer
- Les Gotchas rencontrés pendant la session
- Les décisions architecturales prises

## Commandes courantes

```bash
# Setup initial
pnpm setup                  # Installation complète (env, dépendances, BDD, schéma)

# Développement
pnpm start:dev              # Lance API + UI en développement
pnpm dev:api                # API uniquement (NestJS watch mode)
pnpm dev:ui                 # UI uniquement (Vite dev server)

# Tests
pnpm test                   # Tests unitaires (Vitest), puis tests des scripts de workflow
pnpm test:workflows         # Tests du script d'alerte des sources externes (.github/scripts, node --test)
pnpm --filter api test src/chemin/fichier.spec.ts   # Un seul fichier (chemin relatif au package)
pnpm test:watch             # Tests en mode watch
pnpm test:coverage          # Tests avec rapport de couverture

# Documentation générée
pnpm docs:matrice:gen       # Régénère docs/matrice-scoring.md et les données de la page /comprendre-les-analyses (--check : échoue si divergence)

# Qualité de code
pnpm lint                   # Linter ESLint
pnpm format                 # Formatter Prettier
pnpm typecheck              # Vérification TypeScript
pnpm validate               # Tout vérifier (format + lint + typecheck + test)

# Build
pnpm build                  # Build complet (shared-types + API + UI)

# Base de données
pnpm db:start               # Démarrer PostgreSQL (Docker)
pnpm db:stop                # Arrêter PostgreSQL
pnpm db:reset               # Reset complet (supprime les données)
pnpm db:generate            # Générer les migrations Drizzle
pnpm db:migrate             # Appliquer les migrations
pnpm db:push                # Synchroniser le schéma directement
pnpm db:studio              # Interface Drizzle Studio
pnpm db:restore             # Charger un dump dans la base locale (dumps hors dépôt, DB_BACKUP_DIR)

# Import de données
pnpm db:bpe:import          # Importer les données BPE (commerces INSEE)
pnpm db:transport-stops:import  # Importer les arrêts de transport
pnpm db:ademe-sites:import  # Importer les sites pollués ADEME
pnpm db:ite-fret:import     # Importer les installations terminales embranchées fret (ITE, Cerema)
pnpm db:epci:import         # Importer le découpage administratif (communes et EPCI)
pnpm db:lovac:import        # Importer le référentiel LOVAC (logements vacants par commune)
pnpm db:zonage-abc:import   # Importer le référentiel zonage ABC (tension du marché du logement)
pnpm db:icu:import          # Importer le référentiel des îlots de chaleur urbain (ICU)
pnpm db:reseaux-chaleur:import  # Importer les tracés des réseaux de chaleur urbains
pnpm db:qpv:import          # Importer le référentiel des quartiers prioritaires (QPV)
pnpm db:zones-contrainte-enr:import  # Importer les zones de contrainte réseau EnR (Enedis)
pnpm data:zones-contrainte-enr:preparer <capca.json>  # Régénérer le GeoJSON commité depuis le fichier Enedis
pnpm db:import:all          # Importe tous les référentiels dont la table est vide (--force=<clé,…>, --only=<clé,…>, --strict) ; lancé par le postdeploy
pnpm db:zae:import          # Importer les zones d'activité économique (Cerema Fusac)
pnpm data:zae:preparer <fichier.gpkg>  # Régénérer le GeoJSON commité depuis le GeoPackage Fusac (ogr2ogr requis)
pnpm db:parcelles-personnes-morales:import  # Importer les parcelles des personnes morales (DGFiP, type de propriétaire présumé)
pnpm data:parcelles-personnes-morales:preparer <archive.zip>…  # Régénérer le fichier commité depuis les trois archives DGFiP (unzip requis ; --partiel pour un essai local)

# Table attributaire (ADR-0053, pas un import : aucune entrée dans IMPORT_DATASETS)
pnpm attributaire:peupler   # Recalcule la table depuis la base (--commune=<insee>, --dry-run, --si-necessaire au postdeploy)

# Registre des intégrateurs (ADR-0055, pas un import : aucune entrée dans IMPORT_DATASETS)
pnpm integrateurs:synchroniser  # Reprend les intégrateurs existants (variable d'origines, registre iframe, partenaires) ; idempotent, lancé par le postdeploy
pnpm integrateurs:lister        # Liste les déclarations (id, canal, structure, origine, statut)
pnpm integrateurs:publier <id> <slug|identifiant>  # Active une page personnalisée ou une iframe en attente
pnpm integrateurs:revoquer <id> # Coupe l'accès d'un domaine en une minute au plus (reactiver pour le rétablir)
```

## Architecture

Le projet suit une architecture modulaire NestJS :

```
apps/api/src/
├── enrichissement/         # Enrichissement parcelles (APIs externes + référentiels locaux, cf. IMPORT_DATASETS)
│   ├── adapters/           # Clients APIs externes (IGN, Enedis, GéoRisques, ZAER...)
│   ├── services/           # Logique métier par domaine (cadastre, énergie, transport...)
│   ├── dto/                # Objets de transfert
│   ├── entities/           # Entités domaine
│   └── repositories/       # Accès base de données (référentiels raw_*)
├── evaluation/             # Calcul mutabilité (matrice 32 critères × 7 usages)
│   ├── services/algorithme/ # Matrice, poids, règles d'exclusion, versions
│   ├── dto/                # Objets de transfert
│   └── entities/           # Entités domaine
├── evenements/             # Tracking événements utilisateur
├── stats/                  # Endpoint KPIs publics
├── attributaire/           # Table attributaire par commune (alimentation + route publique, ADR-0053)
├── integrateurs/           # Registre des intégrateurs : déclaration, origines autorisées, contact Brevo (ADR-0055)
├── partenaires/            # Pages partenaires multisites et export CNIG
├── cartofriches/           # Recherche des friches Cartofriches
├── donnees-externes/       # Registre des imports (IMPORT_DATASETS) et monitoring des APIs
├── conservation/           # Purge des identifiants visiteurs au-delà de 25 mois (ADR-0057)
├── metabase/               # Intégration dashboard Metabase
├── shared/                 # Services, guards, database, utilitaires partagés
│   ├── database/           # Schémas Drizzle, migrations
│   └── guards/             # IntegrateurOriginGuard, ApiRefreshTokenGuard
└── scripts/                # Scripts d'import de données (BPE, transport, ADEME)
```

## Versionnage de l'algorithme de mutabilité

L'algorithme de scoring est versionné pour préserver la reproductibilité des évaluations passées et permettre la comparaison entre versions.

- **Source de vérité** : `apps/api/src/evaluation/services/algorithme/versions/` — un fichier par version (`v1.1.ts`, `v1.2.ts`, …), agrégés par `index.ts` (tableau chronologique ascendant, **dernière entrée = version courante**, pointée par `VERSION_COURANTE`). C'est aussi l'ordre renvoyé par `GET /evaluation/algorithme/versions`.
- **Référence métier** : chaque version doit pointer vers le fichier Excel de référence correspondant (matrice 32×7), conservé dans `docs/sources/` (ou équivalent)
- **Exposition** : la version courante et la liste complète sont exposées via `GET /evaluation/metadata` et `GET /evaluation/algorithme/versions`. Toute modification doit **immédiatement** se refléter dans ces endpoints (et dans les exemples Swagger associés).
- **Documentation OBLIGATOIRE** : toute modification de l'algorithme — ajout ou retrait d'un critère, changement de poids, de seuil, de la matrice de scoring, ou de la formule de fiabilité — DOIT être répercutée **dans le même commit** sur :
  - `docs/evaluation-mutabilite.md` (doc métier : liste des critères, poids, poids total, formules, exemples) ; `evaluation-mutabilite.doc.spec.ts` (donc `pnpm test`) échoue si ses critères, ses poids, ses décomptes ou ses libellés d'usages divergent du code
  - `docs/matrice-scoring.md` (matrice complète, **générée** : ne jamais l'éditer à la main). Régénérer avec `pnpm docs:matrice:gen` après tout changement de score, de seuil, de borne de tranche, de poids ou de règle d'exclusion ; `matrice-scoring.doc.spec.ts` (donc `pnpm test`) échoue si le fichier diverge du code. Un nouveau critère exige d'abord son entrée (nom, libellés, tranches) dans `CRITERES` de `algorithme/matrice-scoring.doc.ts`, sinon la génération échoue. La même commande régénère `packages/shared-types/src/documentation/matrice-scoring.data.json`, lu par la page `/comprendre-les-analyses` ; un nouveau critère exige aussi sa définition dans `DEFINITIONS_CRITERES` et, s'il est automatique, sa source dans `sources-criteres.data.ts` (`comprendre-analyses.data.spec.ts` casse sinon)
  - `.claude/context/evaluation-patterns.md` (doc technique : nombre de critères, répartition enrichis/complémentaires, poids total, sémantique)
  - `packages/shared-types/src/recapitulatif/criteres.metadata.ts` (`CRITERES_METADATA` : le `poids` de chaque critère mirroir `POIDS_CRITERES` — un garde-fou casse en cas de divergence), puis régénérer `docs/sources-donnees-externes.md` via `pnpm docs:sources:gen` (la page `/documentation-donnees` et le PDF en découlent, cf. ADR-0026)

  La **source de vérité** est `POIDS_CRITERES` dans `algorithme.config.ts`. Une doc dont le nombre de critères, les poids ou le poids total divergent de `POIDS_CRITERES` est considérée comme un **bug**. Ne JAMAIS livrer un changement d'algo sans avoir mis à jour ces fichiers.

### Procédure pour publier une nouvelle version

Quand une nouvelle version d'algorithme entre en vigueur :

1. Copier les sources datées (Excel, notes de calcul) dans `docs/sources/`
2. Créer un fichier `vX.Y.ts` dans `versions/` avec `dateEffet` (ISO), `description`, `changements`, `pullRequest`, lien vers la source
3. Adapter les règles (`algorithme.config.ts`, calculateurs) jusqu'à `pnpm test` vert
4. **Ajouter l'entrée en fin de l'export agrégé** dans `versions/index.ts` (ordre chronologique ascendant strict) et mettre à jour `VERSION_COURANTE`
5. Mettre à jour les exemples Swagger qui exposent la version (`metadata.dto.ts`, `evaluation.dto.ts`)
6. **Mettre à jour la doc de l'algorithme** (`docs/evaluation-mutabilite.md` + `.claude/context/evaluation-patterns.md`, puis `pnpm docs:matrice:gen` pour `docs/matrice-scoring.md`) : critères, poids, poids total, fiabilité, scores par réponse — en cohérence stricte avec `POIDS_CRITERES`, `MATRICE_SCORING` et `REGLES_EXCLUSION`
7. `pnpm validate`
8. Commit : `feat(algo): publication vX.Y avec <résumé>`

La table attributaire se recalcule seule au déploiement suivant (`peupler-attributaire --si-necessaire` dans le `postdeploy`, ADR-0053) : rien à lancer à la main.

Le test dédié (`versions.spec.ts`) garantit l'ordre chronologique ascendant strict, le format ISO des dates, l'unicité des versions et que `VERSION_COURANTE` correspond à la dernière entrée du registre.

**Règle d'or** : ne JAMAIS hardcoder la version d'algorithme dans la doc ou les exemples Swagger (`docs/matrice-scoring.md` y échappe : générée, donc toujours synchrone) — toujours la lire dynamiquement depuis `versions/index.ts`. Une version désynchronisée entre code et doc casse la confiance des intégrateurs.

## APIs externes intégrées

- **IGN Cadastre** (`cadastre.data.gouv.fr`) : données parcellaires, géométrie, surface
- **BDNB** (`api.bdnb.io`) : surface bâtie, **10 000 appels/mois par IP** et 120/min ; cache 30 jours par parcelle `cache_bdnb_parcelles` + appels groupés (ADR-0052)
- **Enedis** (`data.enedis.fr`) : distance raccordement électrique
- **GéoRisques** (`georisques.gouv.fr`) : 13 APIs risques (RGA, SIS, ICPE, cavités, inondation, CATNAT, etc.), plus CASIAS (anciens sites industriels) pour la seule détection de pollution, rayon de 100 m (ADR-0056). Les fiches ICPE ne comptent que sous régime d'autorisation ou d'enregistrement : en exploitation à 250 m au plus pour le risque technologique, fermées comprises à 100 m au plus pour la pollution (ADR-0059)
- **API Carto Nature** (`apicarto.ign.fr`) : zonages environnementaux, 7 routes (Natura 2000 Habitats et Oiseaux, ZNIEFF 1 et 2, parcs naturels régionaux, réserves naturelles hors Corse et de Corse). Une route en échec laisse `zonageEnvironnemental` indéterminé (ADR-0061)
- **API Carto GPU** (`apicarto.ign.fr`) : zonages patrimoniaux et réglementaires (PLU, Monuments)
- **IGN WFS** (`data.geopf.fr`) : tronçons autoroutiers et bretelles BD TOPO, d'où sont déduites les entrées d'autoroute
- **IGN Itinéraire** (`data.geopf.fr/navigation`) : distance par la route jusqu'à l'entrée d'autoroute la plus proche, ~10 requêtes/s par IP (ADR-0047)
- **ZAER WFS** (`data.geopf.fr`) : zones d'accélération des énergies renouvelables
- **API Service Public** (`service-public.fr`) : coordonnées mairies (centre-ville)
- **Bases locales PostGIS** : arrêts de transport (data.gouv), BPE INSEE (commerces), sites pollués ADEME, installations terminales embranchées fret (`raw_ite_fret`, Cerema ITE 3000 : distance et état de l'ITE la plus proche)
- **Référentiel local QPV** (`raw_qpv`) : quartiers prioritaires de la politique de la ville, géographie 2024 (GeoJSON ANCT), test spatial du centroïde (`pnpm db:qpv:import`, ADR-0039)
- **Référentiel local LOVAC** (`raw_lovac`) : taux de logements vacants par commune, importé annuellement (`pnpm db:lovac:import`) — remplace l'appel live data.gouv.fr, rate-limité sous charge (cf ADR)
- **Référentiel local Zonage ABC** (`raw_zonage_abc`) : zone A/Abis/B1/B2/C par commune, importé à chaque arrêté (`pnpm db:zonage-abc:import`) — remplace l'appel live data.gouv.fr pour la même raison (ADR-0032)
- **Référentiel local Réseaux de chaleur** (`raw_reseaux_chaleur`) : tracés des réseaux de chaleur et de froid, importés depuis France Chaleur Urbaine (`pnpm db:reseaux-chaleur:import`) — remplace l'appel live `/v1/eligibility`, qui mesure la distance sur une géométrie partielle pour environ 8 % des réseaux (ADR-0037)
- **Référentiel local Zones de contrainte EnR** (`raw_zones_contrainte_enr`) : zones de postes sources saturées pour raccorder des projets EnR (Enedis/RTE), importées depuis un GeoJSON compressé commité (`scripts/data/zones-contrainte-enr.geojson.gz`), régénéré chaque mois à partir d'un fichier Enedis **téléchargé à la main** (protection anti-robots, pas d'API) — rappel par issue GitHub mensuelle (ADR-0046)
- **Référentiel local ZAE** (`raw_zae`) : sites Fusac (Cerema) de type « zone d'activité économique », test spatial du centroïde, importés depuis un GeoJSON compressé commité (`scripts/data/zae-fusac.geojson.gz`), régénéré à chaque millésime à partir du GeoPackage **téléchargé à la main** (~10 Go décompressé, pas d'API) ; outre-mer exclu (ADR-0049)
- **Référentiel local Parcelles des personnes morales** (`raw_parcelles_personnes_morales`) : catégorie de propriétaire des parcelles détenues par une personne morale (DGFiP, situation au 1er janvier), une ligne par commune aux parcelles encodées, importée depuis un fichier compressé commité (`scripts/data/parcelles-personnes-morales.txt.gz`), régénéré chaque année à partir de trois archives **téléchargées à la main** (~420 Mo). Sert `typeProprietairePresume`, qui présélectionne le critère saisi « Type de propriétaire » — **non noté, hors algorithme** ; les biens de particuliers n'y figurent pas (ADR-0063)
- **Référentiel local ICU** (`raw_icu`) : îlots de chaleur urbain (CSTB), test spatial sur ~600 communes, importé à chaque millésime (`pnpm db:icu:import`) — **donnée informative, hors algorithme** (ADR-0034)

## Tests

- Fichiers de test à côté des fichiers source (`*.spec.ts`)
- Préférer un test ciblé à toute la suite : `pnpm --filter <api|ui|shared-types> test src/…/x.spec.ts`. **Sans `--`** (pnpm le transmet à Vitest, qui ignore alors le filtre et lance les 78 fichiers de l'API), et **pas depuis la racine** (`pnpm test <fichier>` applique le filtre à chaque package et échoue sur ceux qui n'ont pas ce fichier)
- Utiliser des fixtures pour les données de test
- Mock des APIs externes obligatoire
- Coverage minimum attendu : 80%

## Déploiement

- Plateforme : Scalingo
- CI/CD : GitHub Actions
- Environnements : review apps par PR

## Variables d'environnement

Toutes les variables sont lues via la classe centralisée **`AppConfig`** (`apps/api/src/config/`), validée au démarrage (fail-fast). Ne JAMAIS lire `process.env` directement dans un service : injecter `AppConfig` ou utiliser `getAppConfig()` (singleton, pour les scripts hors DI). Ajouter une nouvelle variable = l'ajouter dans `env.validation.ts` (décorateur de validation) puis exposer un getter typé dans `app.config.ts`. Voir ADR-0016.

### Environnement d'exécution

- `NODE_ENV` : `development`, `staging`, ou `production`
  - `development` : Mode local, bypass de sécurité sur certains guards. **Doit être explicite** : `pnpm dev:api` le pose via `cross-env` ; un `NODE_ENV` absent applique les réglages de production (guards actifs, CORS restreint) et le signale au démarrage (ADR-0051)
  - `staging` : Environnement de pré-production
  - `production` : Environnement de production

### Sécurité des origines (API)

- **Intégrateurs API et QGIS** : pas de variable, ils se déclarent eux-mêmes (`POST /api/integrateurs/declarations`, formulaires du site et extension QGIS) et vivent dans la table `integrateurs` (ADR-0055). Un domaine déclaré est autorisé tout de suite ; `IntegrateursRegistreService` le sert au guard et à CORS (cache d'une minute, recherche en base pour une origine inconnue).
  - Origines codées : `mutafriches.beta.gouv.fr`, `mutafriches.incubateur.ademe.dev` (l'UI doit fonctionner sans base)
  - En mode `development` : guard désactivé
  - Le contrôle d'origine **n'est pas une autorisation** : n'importe qui peut déclarer un domaine. Protections réelles : limite de débit, caches, `pnpm integrateurs:revoquer`
  - Une révocation vaut pour l'**origine, tous canaux confondus** : ne jamais tester le statut d'une seule ligne, passer par `conditionOrigineActive` et `estOrigineRevoquee` (`IntegrateurRepository`)
  - CORS ne lit que le cache (`estOrigineEnCache`) : son middleware passe avant la limite de débit, il ne doit jamais déclencher une requête en base par origine reçue
  - `ALLOWED_INTEGRATOR_ORIGINS` n'est plus lue que par `integrateurs:synchroniser` (reprise) : à retirer une fois la reprise faite sur chaque environnement

- **Intégrateurs iframe** (`/iframe?integrator=<id>`) : pas de variable, ils sont déclarés dans `INTEGRATEURS_IFRAME` (`packages/shared-types/src/integration/integrateurs-iframe.ts`), qui sert à l'UI (domaine du callback) et à l'API (en-tête CSP `frame-ancestors`). Une demande d'iframe entre dans `integrateurs` en `en_attente` et n'ouvre rien seule : ajouter l'entrée au registre, déployer, puis `pnpm integrateurs:publier` (cf. `docs/ajout-partenaire.md`, section 3). Un partenaire qui appelle **aussi** l'API directement déclare son domaine pour le canal `api`.

- `ALLOWED_ORIGINS` : Liste des origines autorisées pour les événements (tracking interne, séparées par des virgules)
  - Origines par défaut : `mutafriches.beta.gouv.fr`, `mutafriches.incubateur.ademe.dev`
  - Localhost autorisé uniquement en mode `development`
  - Note : Les intégrateurs (Benefriches, etc.) ne doivent PAS envoyer d'événements

### Comportement des guards

| Route | Guard | Dev | Staging/Prod |
|-------|-------|-----|--------------|
| POST /enrichissement | IntegrateurOriginGuard | Bypass | Nos origines et domaines déclarés (table `integrateurs`) |
| POST /evaluation/calculer | IntegrateurOriginGuard | Bypass | Nos origines et domaines déclarés (table `integrateurs`) |
| POST /api/integrateurs/declarations | Aucun (formulaires, extension QGIS) | Ouvert | Ouvert, 5 par heure et par IP |
| POST /evenements | OriginGuard | localhost + Mutafriches | Mutafriches uniquement |
| POST /api/donnees-externes/apis/refresh | ApiRefreshTokenGuard | Bypass si token absent | `X-Refresh-Token` (temps constant) |
| POST /api/conservation/identifiants-visiteurs/purge | ApiRefreshTokenGuard | Bypass si token absent | `X-Refresh-Token` (temps constant) |
| GET /api/attributaire/sites | Aucun (lecture publique) | Ouvert | Ouvert, `ThrottlerGuard` global |

CORS reflète nos origines, les dashboards ADEME, `ALLOWED_ORIGINS` (`construireOriginesCors`) et les domaines déclarés du registre (`estOrigineCorsDeclaree`), plus toute origine locale en `development`. Les en-têtes de sécurité viennent de `helmet` ; la CSP se limite à `frame-ancestors` (nous-mêmes, `INTEGRATEURS_IFRAME`, `ALLOWED_ORIGINS`) : un domaine déclaré pour l'API ne suffit pas à nous embarquer. Les autres directives restent à écrire.

### Conservation de l'identifiant visiteur

- `DUREE_CONSERVATION_VISITEUR_MOIS` : durée au-delà de laquelle l'identifiant visiteur est effacé de `evenements_utilisateur` et `evaluations` (25 par défaut). La validation refuse plus de 25 : c'est le plafond CNIL de la mesure d'audience exemptée (ADR-0057). La politique de confidentialité affiche les constantes de `packages/shared-types/src/evenements/conservation.ts`, pas cette variable : on peut raccourcir, jamais allonger.
- La purge tourne chaque jour via le workflow GitHub `purge-identifiants-visiteurs.yml`, avec le même jeton que le monitoring (`API_REFRESH_TOKEN`). Toutes les tâches planifiées vivent dans GitHub Actions : ne pas en créer chez Scalingo (`cron.json`).

### Mesure d'audience Matomo (UI)

Matomo (`stats.beta.gouv.fr`) ne mesure que le **trafic** : pages vues, provenance, appareils (ADR-0058). Les **événements** restent dans `evenements_utilisateur`, lus par Metabase : ne jamais en envoyer à Matomo, ni `visitor_id`, `session_id` ou identifiant d'évaluation (pas de recoupement, condition de l'exemption de consentement). Sans cookie, coupé dans une iframe, URL filtrée par liste blanche (`construireUrlSuivie`). Code : `apps/ui/src/shared/analytics/`, seul lecteur des variables ci-dessous.

- `VITE_MATOMO_URL` (`https://stats.beta.gouv.fr`) et `VITE_MATOMO_SITE_ID` : posées sur l'app Scalingo de **production seulement**. Figées au build : redéployer après un changement. Sans elles, ou en dehors d'un build de production, rien n'est envoyé ; une valeur invalide désactive Matomo avec un `console.warn`
- `VITE_DEBUG_MATOMO=true` : trace les pages vues en console (`[Mutafriches matomo]`) sans rien envoyer

### Contacts des déclarants (Brevo)

Le prénom, le nom et l'adresse e-mail d'une déclaration partent dans Brevo (`POST /v3/contacts`) et ne sont **jamais** écrits en base ni dans les logs (ADR-0055). Une liste par environnement ; l'usage est porté par un attribut booléen par canal (`USAGE_API`, `USAGE_QGIS`, `USAGE_PAGE`, `USAGE_IFRAME`), cumulable parce qu'une mise à jour ne touche que les attributs transmis. `TYPE_ACCES` (texte) nomme en clair le dernier accès demandé (« API », « Extension QGIS », « Page personnalisée », « Iframe ») et s'écrase à chaque déclaration. `ACCEPTE_CONTACT` (booléen) porte le consentement aux sollicitations (retours d'expérience, évolutions du service) : la case des formulaires est décochée par défaut, l'attribut n'est transmis que si elle est cochée et n'est jamais remis à faux par une déclaration ultérieure (le retrait passe par la désinscription). Sans lui, l'adresse ne sert qu'au suivi de l'accès : ne cibler une campagne que sur `ACCEPTE_CONTACT = true`. Ces six attributs, `STRUCTURE` (nom de la structure), `TYPE_STRUCTURE`, `DOMAINE`, `PRENOM` et `NOM` doivent tous être définis dans le compte Brevo : l'API l'exige pour tout attribut transmis, et un compte peut nommer l'identité `FIRSTNAME` / `LASTNAME` par défaut. Le comportement face à un attribut absent n'a pas été vérifié sur un vrai compte : le tester en staging avant la production.

- `BREVO_API_KEY` : clé d'API Brevo
- `BREVO_LISTE_ID` : identifiant de la liste de l'environnement (une en staging, une en production)
- Sans clé ou sans liste (local, review apps), le contact n'est pas transmis : la déclaration est acceptée et la ligne garde `contact_enregistre = false`

### Contact multisites (calendrier de rendez-vous)

La modale de contact, ouverte par « Échanger avec l'équipe Mutafriches » (page résultats), embarque le **calendrier de rendez-vous de l'incubateur ADEME** (instance Cal.com `rdv.incubateur.ademe.fr`) en iframe (cf. ADR-0020 et ADR-0056). **Aucune donnée nominative n'est collectée ni stockée**, et l'application **n'envoie plus d'e-mails transactionnels** (la brique `mailer/`, le module `contact/` et la table `demandes_contact` ont été supprimés). L'ouverture de la modale reste tracée (`OUVERTURE_MODALE_MULTISITES`, sans PII).

- `VITE_CALENDRIER_RDV_URL` (UI) : URL de réservation Cal.com embarquée (défaut : calendrier de l'équipe). Le script d'embed, l'origine et le chemin en sont dérivés. Config dans `apps/ui/src/shared/config/calendrier-rdv.config.ts`. `VITE_ZCAL_URL` n'est plus lue.
- Le script d'embed exige une file `window.Cal.q` en place avant son chargement, et ignore un second `inline` tant que le premier est dans le document (`CalendrierRdvEmbed.tsx`).
- Réintroduire un envoi d'e-mails imposerait de recréer une brique dédiée : voir les ADR-0015 / 0017 (remplacés) comme référence d'implémentation.

## Documentation contextuelle

- @.claude/context/enrichissement-patterns.md — Comment ajouter un nouveau domaine ou une nouvelle API externe
- @.claude/context/security-rules.md — Checklist sécurité (secrets, validation, injection SQL, guards)
- @.claude/context/feature-example.md — Parcours complet d'ajout d'une source d'enrichissement
- @.claude/context/evaluation-patterns.md — Algorithme de scoring (matrice 32×7), fiabilité, cache, sémantique `null` vs `undefined`

## Gotchas

Pièges rencontrés en session. Chaque entrée documente un piège pour éviter d'y retomber.

### `enrichissements` ne compte pas des qualifications utilisateur

- La table enregistre une ligne par appel à `POST /enrichissement`, **cache hits re-loggés
  inclus** (`enrichissement_source_id` non nul) et **robots inclus**. La pré-chauffe
  quotidienne des sites partenaires y écrit une ligne par parcelle et par jour : en septembre
  2026, 12 319 lignes pour 1 324 parcelles distinctes, dont 69 % de pré-chauffe.
- Tout ratio construit sur cette table comme dénominateur est faux d'un facteur ~5. Le
  « taux de conversion » Metabase affichait 13,3 % là où le parcours réel est à ~69 %.
- Depuis l'ADR-0041, écarter la pré-chauffe avec `source_utilisation IS DISTINCT FROM
  'PREFETCH'` (un `<>` exclurait aussi les ~500 lignes à NULL, d'origine inconnue mais pas
  robotique) — et **le marquage ne vaut que pour l'avenir** : sur l'historique, mesurer l'usage
  sur `evenements_utilisateur` (`enrichissement_termine` → `resultats_mutabilite`), qu'aucun
  robot n'alimente.
- `evaluations` reste un signal propre : la pré-chauffe n'appelle jamais `/evaluation/calculer`.
- `integrateur LIKE 'partenaire:%'` n'est **pas** un filtre fiable avant fin juillet 2026 : le
  backfill a rétro-tagué de l'historique de pré-chauffe.

### Événement rejeté silencieusement : l'identifiant doit être mono-parcelle

- Le DTO d'événement impose `@MaxLength(20)` et `@Matches(/^[0-9A-Z]+$/)` sur
  `identifiantCadastral`. En multi-parcelle, `state.identifiantSite` est la **liste jointe par
  virgules** (`"49020000AK0118,49020000AK0119"`) : 29 caractères et une virgule, donc rejetée
  en 400. `EvenementsService.enregistrerEvenement()` avale l'erreur — le parcours continue,
  l'événement disparaît, rien n'apparaît ni en console ni en base.
- **Toujours** passer par `identifiantCadastralTracking(state.enrichmentData,
  state.identifiantSite)` (`apps/ui/src/shared/form/tracking.utils.ts`) pour tout événement
  porteur d'un identifiant. Ne jamais transmettre `state.identifiantSite` directement.
- **Impact historique à connaître avant de lire toute statistique d'étape.** Le bug a touché
  les trois pages de qualification jusqu'en septembre 2026 : toute session multi-parcelle
  perdait ses trois étapes, tout en conservant `enrichissement_termine` et
  `resultats_mutabilite` (qui, eux, dérivaient déjà un identifiant valide). Conséquences :
  - `qualification_site`, `qualification_environnement` et `qualification_risques` sont
    **sous-comptés** sur tout l'historique — d'environ 14 % des sessions arrivées aux
    résultats, soit la part d'usage multi-parcelle (18 sessions sur 130, 90 jours au
    2026-09-17).
  - L'entonnoir paraissait incohérent : plus de sessions aux résultats qu'à la dernière étape.
  - Leurs effectifs vont **bondir après le déploiement du correctif** sans qu'aucun
    comportement utilisateur n'ait changé : ne pas lire ce saut comme une amélioration.
  - En revanche, le taux `enrichissement_termine` → `resultats_mutabilite` n'est **pas**
    affecté et reste comparable avant/après.

### Deux parcours émettent `resultats_mutabilite`, un seul passe par la qualification

- Le parcours standalone (`/analyser`) enchaîne enrichissement → `qualification_site` →
  `qualification_environnement` → `qualification_risques` → `resultats_mutabilite`. La page
  partenaire (`/partenaires/<slug>`) enchaîne enrichissement → `resultats_mutabilite` **sans
  aucune étape de qualification** : la connaissance terrain s'y saisit en ligne et vit en
  localStorage (ADR-0021).
- Les deux parcours se séparent via `integrateur LIKE 'partenaire:%'`, posé par
  `useEventTracking({ integrateurOverride })` : toujours ventiler avant de comparer des étapes,
  les populations n'ayant rien à voir (professionnels traitant une liste d'un côté, découverte
  du produit de l'autre).
- **Ne pas surestimer cet effet pour autant.** Au 2026-09-17, le parcours partenaire pèse 8
  sessions sur 888 : il n'explique quasiment rien d'un entonnoir incohérent. L'essentiel de
  l'écart venait du bug de tracking multi-parcelle décrit ci-dessous.
- **Piège d'arithmétique** : `résultats − risques` ne donne PAS le nombre de sessions arrivées
  aux résultats sans étape risques, puisque des sessions atteignent les risques sans aller aux
  résultats. Les deux quantités se compensent. Toujours compter directement
  `COUNT(*) FILTER (WHERE resultats AND NOT risques)`.
- **Ce n'est pas de la fragmentation de session** : une session coupée produit une seconde
  session sans `enrichissement_termine`, donc exclue du dénominateur. La fragmentation retire
  du numérateur, elle ne peut pas créer d'excédent.

### Un intégrateur API est identifié par l'hôte de son `Origin`, pas par `?integrateur=`

- La même valeur est dans `integrateurs.cle_stats` (ADR-0055) : hôte pour l'API, `qgis:<hôte>`
  quand l'extension QGIS se nomme par l'en-tête `X-Mutafriches-Client`, `partenaire:<slug>` pour
  une page, identifiant `integrator` pour une iframe. Joindre sur cette colonne plutôt que
  d'ajouter un `CASE`.
- L'hôte standalone se compare par **égalité stricte**. Jusqu'en novembre 2026, une recherche de
  sous-chaîne classait `qgis.mutafriches.beta.gouv.fr` en `SITE_STANDALONE` sans intégrateur :
  les appels de l'extension QGIS antérieurs sont comptés avec le site.
- `OrigineDetectionService` ne lit `?integrateur=` qu'avec `iframe=true`. En appel API direct,
  `integrateur` vaut l'hôte de l'origine déclarée (`benefriches.ademe.fr`) : les buckets
  Metabase (`ILIKE '%benefriches%'`…) reposent sur cette valeur. Ne pas promettre de slug à
  un intégrateur, et ne pas élargir `?integrateur=` sans réécrire ces buckets (ADR-0030).
- Jusqu'en septembre 2026, ces appels étaient classés `IFRAME_INTEGREE` à tort (l'iframe tourne
  sur notre domaine, elle ne peut pas porter une origine tierce). La migration 0037 reclasse
  l'historique en `API_DIRECTE` (AURA, Indre, ARNIA). Le vrai trafic iframe (`iframe=true` :
  Bénéfriches, `demo`) reste `IFRAME_INTEGREE`.
- En iframe, `integrateur` vaut le paramètre `integrator` de l'URL (`benefriches`), ou à défaut
  l'hôte du parent : un hôte dans `integrateur` ne suffit donc pas à conclure à un appel API.
  Seuls `enrichissements` et `sites` sont sans ambiguïté (l'UI n'y pose jamais `iframe=true`).

### `dist` de shared-types périmé → tests API en échec fantôme

- Les tests de l'API résolvent `@mutafriches/shared-types` depuis son **`dist` compilé** (le `vitest.config.ts` de l'API n'aliase que `@` → `/src`, pas le package). Un `dist` obsolète fait donc échouer des tests API sur des symptômes trompeurs (ex. `criteres-metadata.guard.spec.ts` : `CRITERES_METADATA` vs `POIDS_CRITERES` désalignés alors que les **sources** sont cohérentes).
- Le build **incrémental** (`pnpm --filter shared-types build`) ne régénère pas toujours les fichiers modifiés. En cas de doute, forcer un build propre : `rm -rf packages/shared-types/dist && pnpm --filter shared-types build`.
- Avant de conclure à un bug de source suite à un échec de test API portant sur un type/constante partagé, **rebuild proprement shared-types** et relancer. `pnpm validate` ne rebuild pas shared-types : le faire en amont si les types partagés ont changé.

### Embeds tiers en modale : `loading="lazy"` invisible sous Firefox

- Une iframe `loading="lazy"` placée dans le conteneur scrollable d'une modale DSFR (`.fr-modal__body`, `overflow-y: auto`) n'est **jamais chargée par Firefox** : elle reste à la hauteur de son placeholder, sans erreur ni requête réseau. Chromium a un correctif pour le lazy loading dans les scrollers imbriqués, pas Gecko.
- Symptôme trompeur : « ça marche sur Chrome, pas sur Firefox » alors que rien n'est bloqué (ni CSP, ni ETP, ni liste de traqueurs).
- Correctif : repasser l'iframe en `loading = "eager"` dès son insertion (ADR-0031, écrit pour l'ancien embed ZCal). Vérifier en Firefox headless : `firefox --headless --profile <dir> --screenshot out.png <url>`.
- L'embed Cal.com actuel (`CalendrierRdvEmbed.tsx`, ADR-0056) ne pose pas `loading="lazy"` : le revérifier si le script de l'instance change.

### Parcelle partenaire absente du cadastre : écartée en silence

- Les listes partenaires viennent des fichiers fonciers, souvent d'un millésime de retard sur
  apicarto. Une parcelle divisée ou renumérotée depuis n'est pas trouvée, et
  `enrichirMulti` la retire du site sans erreur (seule trace : `Cadastre:<id>` dans
  `sourcesEchouees`). Carte partielle, surface sous-estimée, indices faussés.
- Symptôme : « le site a 8 parcelles mais une seule est en surbrillance ». Ce n'est pas un bug
  de carte. La page partenaire l'affiche désormais en alerte.
- Correctif : `pnpm partenaires:reconcilier-cadastre` (ADR-0044), puis report des successeurs
  dans les fichiers UI et backend, et migration de données sur `partenaire_sites` : le seed
  ne réécrit jamais un site existant (`ON CONFLICT DO NOTHING`).

### Identifiants cadastraux

- Les identifiants Corse utilisent `2A` / `2B` au lieu de `20` dans le code département
- Le format complet fait 14 caractères : `IIIIIPPPSSNNNN` (code INSEE sur 5, préfixe sur 3, section sur 2, numéro sur 4) ; 13 quand la section d'une lettre n'est pas préfixée d'un zéro
- Le code INSEE occupe **toujours les 5 premiers caractères**, outre-mer compris : l'IGN code La Réunion `97` + `416` (`97416000EL0140`), jamais `974` + `16`. Lire le département sur 3 caractères a fait échouer toutes les parcelles d'outre-mer de novembre 2025 à décembre 2026 (code INSEE `974160` refusé par l'IGN)
- TOUJOURS valider le format avant d'appeler les APIs cadastrales

### Quota BDNB : 10 000 appels par mois et par IP sortante

- Le quota compte des **appels HTTP** (une parcelle de plus de 10 groupes de bâtiments en coûte plusieurs), est porté par l'**IP sortante** (staging en `osc-fr1`, prod en `osc-secnum-fr1` : quotas distincts, fenêtres à dates différentes) et se lit dans les en-têtes `x-quota-remaining` / `x-quota-reset` (millisecondes epoch). Au-delà : 429 « Quota exceeded » jusqu'à la remise à zéro, à ne pas confondre avec le 429 par minute.
- Vérifier depuis un conteneur (le quota est celui de l'IP du conteneur) : `scalingo --region osc-secnum-fr1 --app mutafriches run "curl -si '<url BDNB>' | grep -i x-quota"`. Un appel réussi consomme 1 requête.
- La surface bâtie est servie par `SurfaceBatieService` : cache `cache_bdnb_parcelles` (30 jours), puis appels groupés `in.(…)`. Les pannes de 2026 (fin juillet à mi-août, fin août à mi-septembre) étaient un quota épuisé par la pré-chauffe, pas des rafales. **Ne pas rappeler la BDNB en boucle pour tester** : vieillir `date_recuperation` pour forcer un recalcul.

### GéoRisques : un 404 n'est pas toujours une panne, et une route peut disparaître

- `/old` répond **404 « Pas de résultat trouvé »** quand le point n'est soumis à aucune obligation de débroussaillement : `OldService` le lit comme une absence, sur la foi de `response_code: 404` dans le corps. Les autres routes répondent 200 avec une liste vide.
- `/ppr` a été retirée sans préavis (404 « No endpoint ») et remplacée par `/gaspar/pprn`, `/gaspar/pprt`, `/gaspar/pprm` : le PPR est resté en échec d'août à décembre 2026 sans alerte (ADR-0060). La spec fait foi : `https://www.georisques.gouv.fr/api/v3/api-docs`.
- Le monitoring classe tout 4xx en `down` : une sonde doit viser un point qui a un résultat (`api-monitoring.config.ts`). Il y a une sonde par route appelée, et une sonde `down` en production ouvre une issue GitHub (ADR-0062).

### Fiabilité : sémantique `null` vs `undefined`

- `null` = recherche effectuée, aucun résultat → **compte comme renseigné** (contribue à la fiabilité)
- `undefined` = donnée indisponible (erreur technique) → **ne compte pas**
- `"ne-sait-pas"` = réponse utilisateur explicite → **ne compte pas**
- Ne JAMAIS confondre `null` et `undefined` dans le calcul de fiabilité

### Score NEUTRE dans l'algorithme

- Le score `NEUTRE = 0.5` est ajouté **simultanément** aux avantages ET aux contraintes
- C'est un comportement intentionnel qui reproduit le fichier Excel original
- Ne PAS modifier ce comportement sans valider avec la formule Excel de référence

### Mutation du Site

- Les services d'enrichissement **mutent directement** l'objet `Site` passé en paramètre
- C'est un pattern volontaire (pas de retour de données, mutation in-place)
- Le `Site` traverse tout le pipeline : enrichissement → évaluation → persistance

### Cache d'évaluation

- Si les données complémentaires contiennent `"ne-sait-pas"` → **pas de mise en cache** (résultat partiel)
- Le cache compare les 9 champs complémentaires requis en itérant sur `CHAMPS_COMPLEMENTAIRES_REQUIS` (pas de hash, pas de liste en dur)
- `raccordementEau` est exclu de la comparaison et de la règle `ne-sait-pas` : dérivé de `surfaceBati`, il est ignoré au scoring
- TTL de 24 heures, basé sur le `siteId` (identifiant cadastral)

### PostGIS et coordonnées

- Les coordonnées en entrée sont en WGS84 (EPSG:4326 — latitude/longitude)
- Les calculs spatiaux PostGIS utilisent le SRID 4326
- Lambert 93 (EPSG:2154) est utilisé pour certaines distances métriques
- TOUJOURS valider les coordonnées (latitude -90/+90, longitude -180/+180) avant les requêtes PostGIS

### Pattern `ApiResponse<T>` des adapters

- Les adapters ne doivent JAMAIS throw — ils retournent `{ success: false, error: ... }`
- TOUJOURS mesurer le `responseTimeMs` pour le monitoring
- TOUJOURS configurer un `timeout` sur les appels HTTP (10s par défaut)

### API Carto Nature : une route qui échoue n'est pas une zone absente

- Hors zone, chaque route `/nature/*` répond **200 avec une collection vide**. Un 404 vient donc d'une route retirée ou mal nommée, jamais d'une absence : l'adapter le journalise en erreur.
- De novembre 2025 à décembre 2026, l'adapter appelait trois chemins qui n'ont jamais existé (`natura2000-directive-habitats`, `natura2000-directive-oiseaux`, `reserves-naturelles`) : Natura 2000 et les réserves n'étaient jamais détectées, le site sortait `hors-zone` et `ApiCartoNature` restait dans `sourcesUtilisees` (ADR-0061). **Aucun `natura-2000` ni `reserve-naturelle` dans les enrichissements de cette période** : ne pas lire cette absence comme un fait de terrain, ni la hausse qui suit le correctif comme un changement d'usage.
- Les noms de routes se lisent dans la spec (`https://apicarto.ign.fr/api/doc/nature.yml`), pas dans un libellé : `rnn` = réserves hors Corse, `rnc` = réserves de **Corse** (pas « régionales »), `rncf` = réserves de chasse et de faune sauvage, `pn` = parcs nationaux.
- `ZonageEnvironnementalService` distingue trois états par détection : zone trouvée, aucune zone (toutes les routes ont répondu), `null` (indéterminé). Ne jamais écrire `reponse.success ? n : 0`.
- Toute route ajoutée à `ROUTES_API_CARTO_NATURE` est sondée par le monitoring (`api-monitoring.config.spec.ts`).

### Déploiement Scalingo — review apps, migrations et scripts d'import

- Les review apps par PR (`mutafriches-preprod-prXXX`) ont une **base de données éphémère créée à la volée** par Scalingo (clone de l'app parente au moment de la création de la PR). Tester une migration sur une review app **ne reflète pas** ce qui se passera en production : la DB de la review app peut être quasi-vide ou contenir un snapshot daté.
- Pour valider une migration avant un merge en main, **toujours** :
  1. La rejouer sur la DB locale restaurée depuis un backup de prod (`pnpm db:restore`, cf. `docs/ops/db-local.md`)
  2. Vérifier les requêtes/jointures contre la volumétrie réelle
- **`ts-node` ne fonctionne PAS en runtime sur Scalingo** : il est en `devDependencies` et Scalingo le supprime au `Pruning devDependencies` (changement de buildpack autour de pnpm 10.x). Tous les scripts CLI (imports, prefetch, etc.) doivent être appelés sur la version compilée par `nest build` :
  ```json
  "db:epci:import": "node dist/src/scripts/import-epci-communes.js"
  ```
  Pas de `ts-node -r tsconfig-paths/register src/scripts/...ts` qui ne tournera qu'en dev (et même en dev il faut avoir un `dist/` à jour : `pnpm --filter api build:nest`). En prod, Scalingo a compilé `dist/` au build avant le prune, donc tout est disponible.
- **Les imports de référentiels sont lancés au déploiement par `import-all`** (ADR-0050) : le `postdeploy` enchaîne `drizzle-kit migrate` (en `dependencies`, donc non pruné), `node dist/src/scripts/synchroniser-integrateurs.js` (reprise du registre des intégrateurs, ADR-0055 : seule étape dont l'échec **bloque** le déploiement, un registre vide refuserait tous les intégrateurs) puis `node dist/src/scripts/import-all.js`, qui parcourt `IMPORT_DATASETS` et n'importe que les référentiels dont la table est **vide**, puis `peupler-attributaire.js --si-necessaire` (table attributaire remplie si vide, sinon recalcul des lignes d'une ancienne version d'algorithme, ADR-0053). Un référentiel déjà rempli n'est **jamais** mis à jour par ce biais : pour un nouveau millésime ou un fichier commité modifié, lancer à la main `scalingo --app <app> run "pnpm db:import:all --force=<clé>"` (ou `pnpm db:xxx:import`).
- Un import en échec (data.gouv.fr indisponible) **ne bloque pas** le déploiement : il est loggué en fin de `postdeploy` et la table reste vide, ce que signalent `GET /donnees-externes/imports` (`hasEmptyImport`) et l'alerte « référentiel VIDE » des repositories. Relancer `pnpm db:import:all` ensuite.

## Points d'attention

1. Les identifiants cadastraux français ont des formats complexes (DOM-TOM, Corse)
2. Coordonnées en Lambert 93 (EPSG:2154) pour la France métropolitaine
3. Données spatiales gérées via PostGIS
4. Conformité DSFR obligatoire pour l'UI
