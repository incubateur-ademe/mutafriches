# Vulnérabilités de dépendances : suivi et acceptations

> Registre imposé par `CLAUDE.md` (section « Audit de sécurité des dépendances »).
> Toute vulnérabilité remontée par `pnpm audit` est soit **corrigée**, soit **tracée ici**
> avec sa sévérité, son paquet, son chemin transitif, et une justification d'acceptation
> ou un plan de correction (version cible + échéance).
>
> Aucune vulnérabilité ne doit être acceptée silencieusement.

## Comment reproduire l'audit

```bash
pnpm audit --prod   # Périmètre runtime : ce qui tourne réellement sur Scalingo
pnpm audit          # Tout, devDependencies incluses (outillage dev/build)
```

Le périmètre `--prod` est celui qui compte pour l'exposition réelle : Scalingo supprime les
`devDependencies` à l'étape `Pruning devDependencies` du build (cf. « Gotchas » de `CLAUDE.md`),
donc l'outillage de build n'est jamais présent dans le conteneur qui sert le trafic.

## Mécanisme de correction : overrides pnpm

Les vulnérabilités transitives qu'aucun bump de dépendance directe ne couvre sont corrigées
par un **plancher de version** dans la section `overrides` de `pnpm-workspace.yaml`, chaque
entrée portant son GHSA et sa justification en commentaire. Ce fichier est la source de vérité :
les planchers y sont relevés au fil des avis, et un plancher devenu obsolète est un bug.

Quand la plage semver de la dépendance directe couvre déjà le correctif, on ne crée pas
d'override : un simple `pnpm update -r <paquet>` suffit et évite d'accumuler de la dette
d'override.

---

## Audit du 2026-09-11 — périmètre runtime (`--prod`)

**État initial** : 10 vulnérabilités (5 high, 3 moderate, 2 low), toutes transitives.
**État final** : `pnpm audit --prod` → `No known vulnerabilities found`.

Les 10 ont été **corrigées**, aucune n'a été acceptée. Détail ci-dessous, conservé comme
trace d'analyse (notamment l'atteignabilité réelle, qui justifie la priorisation).

### multer — 3 high + 1 low — CORRIGÉ

| Champ | Valeur |
|-------|--------|
| Sévérité | 3 high, 1 low |
| Version installée | 2.2.0 → **2.3.0** |
| Avis | GHSA-wc9g-mqfw-jrwm (high, DoS via noms de champs multipart forgés), GHSA-535w-7cp7-47q4 (high, DoS via index de tableau surdimensionné), GHSA-qfvm-cv95-jqjf (high, DoS par fuite de descripteurs sur upload interrompu), GHSA-qvfw-j98x-7q72 (low, contournement de la limite de taille via race `fileFilter` async) |

Chemins transitifs (4) :

```
apps__api>@nestjs/platform-express>multer
apps__api>@nestjs/core>@nestjs/platform-express>multer
apps__api>@nestjs/swagger>@nestjs/core>@nestjs/platform-express>multer
apps__api>@nestjs/throttler>@nestjs/core>@nestjs/platform-express>multer
```

**Atteignabilité : nulle (vérifié).** L'API n'expose aucun endpoint d'upload : une recherche sur
`multer`, `FileInterceptor`, `FilesInterceptor`, `AnyFilesInterceptor`, `UploadedFile`,
`MulterModule` et `multipart` dans `apps/` et `packages/` ne remonte **aucune occurrence**.
Côté `@nestjs/platform-express`, `multer` n'est chargé que par `require("multer")` dans
`multer/interceptors/*.interceptor.js` — des modules qu'aucun de nos contrôleurs n'importe.
Le paquet est donc présent dans l'arbre de dépendances mais jamais chargé au runtime.

**Pourquoi un override et pas un bump.** `@nestjs/platform-express` **épingle `multer` à une
version exacte** (`2.2.0`), et ce jusqu'à la dernière publiée : vérifié sur 11.1.27 (`2.1.1`),
11.1.28, 11.1.29, 11.2.0 → 11.2.3, **et aussi sur 12.0.1**. Même un bump majeur vers NestJS 12
ne corrige donc pas ces avis. L'override est le seul levier ; le plancher existant
(`multer: ">=2.2.0"`, posé en juin 2026) était simplement devenu obsolète.

Correction : plancher relevé à `>=2.3.0` dans `pnpm-workspace.yaml`.

### js-yaml — 1 high + 1 moderate — CORRIGÉ

| Champ | Valeur |
|-------|--------|
| Sévérité | 1 high, 1 moderate |
| Version installée | 5.2.0 → **5.4.1** |
| Avis | GHSA-pm4m-ph32-ghv5 (high, temps de parsing exponentiel sur les collections de flux ; corrigé en >=5.2.2), GHSA-724g-mxrg-4qvm (moderate, DoS quadratique via le tag `!!omap` de `YAML11_SCHEMA` ; corrigé en >=5.2.1) |

Chemin transitif (1) :

```
apps__api>@nestjs/swagger>js-yaml
```

**Atteignabilité : nulle (vérifié).** Les deux avis portent sur le **parsing** de YAML.
Or `@nestjs/swagger` n'utilise `js-yaml` que pour **sérialiser** : son unique appel est
`jsyaml.dump(documentToSerialize, ...)` dans `dist/swagger-module.js`, qui produit le document
OpenAPI en YAML. Aucun chemin de code ne passe de YAML non fiable à `load()`. De notre côté,
aucune occurrence de `js-yaml`, `yaml.load` ou `parseYaml` dans `apps/` et `packages/`.
À noter que Swagger est exposé publiquement en production (`SwaggerModule.setup("api", ...)`
est appelé sans condition dans `apps/api/src/main.ts`), mais cet endpoint **émet** du YAML,
il n'en consomme pas.

Correction : plancher relevé de `>=4.2.0` à `>=5.2.2` dans `pnpm-workspace.yaml`
(`@nestjs/swagger` épingle `js-yaml` à `4.1.1` exact ; l'override pré-existant forçait déjà
la majeure 5, le relèvement reste donc dans la même majeure).

### qs — 2 moderate — CORRIGÉ

| Champ | Valeur |
|-------|--------|
| Sévérité | 2 moderate |
| Version installée | 6.15.2 → **6.16.0** |
| Avis | GHSA-x5fp-wj9c-mxmx (contournement de `arrayLimit` via parsing de virgules dans les clés à crochets), GHSA-4mjr-xmp4-gh2g (DoS via `isBuffer` contrôlé par l'attaquant) |

Chemins transitifs (12), via `express` directement et via `express>body-parser`, eux-mêmes
atteints depuis `@nestjs/platform-express`, `@nestjs/core`, `@nestjs/swagger`,
`@nestjs/throttler`, `express` et `swagger-ui-express`. Forme représentative :

```
apps__api>@nestjs/platform-express>express>qs
apps__api>@nestjs/platform-express>express>body-parser>qs
```

**Atteignabilité : réelle.** `qs` parse la query string de **chaque requête HTTP** servie par
Express, et `body-parser` s'en sert pour les corps `urlencoded` (le body parser de NestJS est
actif : `main.ts` ne passe pas `bodyParser: false` à `NestFactory.create`). Aucune justification
d'acceptation possible : à corriger, ce qui est fait.

Correction : plancher relevé de `>=6.15.2` à `>=6.16.0`. La plage d'`express` (`qs: ^6.14.0`)
accepte nativement 6.16.0 ; l'override est conservé pour garder le plancher explicite, en
cohérence avec l'entrée existante.

### body-parser — 1 low — CORRIGÉ

| Champ | Valeur |
|-------|--------|
| Sévérité | low |
| Version installée | 2.2.1 → **2.3.0** |
| Avis | GHSA-v422-hmwv-36x6 — DoS : une valeur de `limit` invalide désactive silencieusement le contrôle de taille (corrigé en >=2.3.0) |

Chemins transitifs (6), tous via `express>body-parser`. Forme représentative :

```
apps__api>@nestjs/platform-express>express>body-parser
apps__api>swagger-ui-express>express>body-parser
```

**Atteignabilité : limitée.** L'avis suppose une valeur de `limit` invalide passée au body
parser ; nous n'en configurons aucune (body parser par défaut de NestJS), donc la limite par
défaut reste appliquée. Corrigé quand même : la plage d'`express` (`body-parser: ^2.2.1`)
couvre déjà 2.3.0, le correctif ne coûte qu'un rafraîchissement du lockfile.

Correction : `pnpm update -r body-parser` (pas d'override ajouté, la plage directe suffit).

### react-router — 1 high — CORRIGÉ

| Champ | Valeur |
|-------|--------|
| Sévérité | high |
| Version installée | 7.18.0 → **7.18.3** |
| Avis | GHSA-qwww-vcr4-c8h2 — contournement de la protection CSRF en **mode RSC** : l'action est exécutée avant la réponse 400 (corrigé en >=7.18.2) |

Chemin transitif (1) :

```
apps__ui>react-router-dom>react-router
```

**Atteignabilité : nulle (vérifié).** L'avis ne concerne que le **mode RSC** (React Server
Components), que l'UI n'utilise pas : c'est une SPA strictement client. `apps/ui/src/main.tsx`
monte un `BrowserRouter` et `App.tsx` déclare ses routes via `Routes`/`Route` ; les 26 imports
de `react-router-dom` du projet se limitent à `Link`, `useNavigate`, `useLocation` et
`useParams`. Aucune occurrence de `react-router/server`, `ServerRouter`, `createStaticHandler`,
`StaticRouter`, `renderToPipeableStream` ni d'une quelconque API `unstable_*`. Le bundle est
produit par Vite et servi en statique par NestJS (`app.useStaticAssets`, catch-all SPA renvoyant
`index.html`) : il n'existe aucun rendu serveur.

Correction : `pnpm update -r react-router react-router-dom` — la plage déclarée (`^7.18.0`)
couvrait déjà le correctif, seul le lockfile était en retard. Pas d'override ajouté.

---

## Audit du 2026-09-11 — outillage dev/build (hors `--prod`)

**État initial** : 23 vulnérabilités (1 critical, 18 high, 4 moderate), toutes hors périmètre
runtime. **État final** : `pnpm audit` (devDependencies incluses) → `No known vulnerabilities found`.

Les 23 ont été **corrigées**, aucune n'a été acceptée. Le détail est conservé comme trace
d'analyse, notamment parce que le levier efficace n'était pas celui attendu.

| Paquet | Sévérité | Installé → résolu | Levier |
|--------|----------|-------------------|--------|
| `@xhmikosr/decompress` | **critical** | 11.1.1 → 11.1.4 | re-résolution (plage parent permissive) |
| `brace-expansion` | 6 × high | 1.1.15 → 1.1.18 ; 5.0.6 → 5.0.9 | re-résolution |
| `fast-uri` | 6 × high | 3.1.2 → 3.1.7 | plancher d'override relevé |
| `browserslist` | 2 × high | 4.28.2 → 4.28.9 | override ajouté (webpack retenait 4.28.2) |
| `nanoid` | 2 × high | 3.3.12 → 3.3.18 | suit `postcss` |
| `postcss` | 1 high + 1 moderate | 8.5.15 → 8.5.28 | bump de `@tailwindcss/postcss` et `vite` |
| `shell-quote` | 1 × high | 1.8.4 → 1.9.0 | bump de `concurrently` |
| `vitest` / `@vitest/mocker` | 2 × moderate | 4.1.9 → 4.1.11 | bump direct |
| `baseline-browser-mapping` | 1 × moderate | 2.10.33 → 2.11.21 | suit `browserslist` |

**Ce qui bloquait réellement.** Six de ces paquets ne bougeaient pas malgré un
`pnpm update -r` direct, parce que le blocage venait d'un **parent** et non d'eux :
`@tailwindcss/postcss@4.3.1` épingle `postcss` à `8.5.15` **exact** (ce qui verrouillait aussi
`nanoid` en dessous), `concurrently@10.0.3` épingle `shell-quote` à `1.8.4`, et `webpack`
retenait `browserslist@4.28.2` (donc `baseline-browser-mapping`). Le levier correct était de
bumper ces parents, tous dans leur plage déclarée, plutôt que d'empiler des overrides sur les
enfants. Seuls deux overrides ont été nécessaires au total.

**Bornes hautes sur les overrides.** Un plancher nu (`>=x.y.z`) laisse pnpm franchir une
majeure : en relevant `fast-uri` à `>=3.1.6`, la résolution est partie en **4.1.4**, sous un
`ajv` qui déclare `^3.0.1`. Les deux entrées touchées sont donc bornées (`>=3.1.6 <4`,
`>=4.28.7 <5`). Deux planchers **préexistants** ont le même défaut et sont aujourd'hui
plusieurs majeures au-dessus de leur intention : `piscina: ">=4.9.3"` résout en **5.2.0** et
`diff: ">=4.0.4"` en **9.0.0**. Ils ne sont pas corrigés ici : ils tournent ainsi depuis juin
2026 sans incident, et les rétrograder serait plus risqué que les laisser. À borner lors d'une
prochaine intervention sur ces paquets.

**Pourquoi ces 23 n'étaient pas une urgence de production** (et le restent pour l'avenir) : ces
paquets appartiennent à la chaîne d'outillage (`@nestjs/cli`, `@swc/cli`, `eslint`,
`@typescript-eslint`, `eslint-plugin-react-hooks`, `vitest`, `webpack`, `concurrently`).
Scalingo les supprime au `Pruning devDependencies` : ils ne sont **pas présents dans le
conteneur de production**. Leur surface d'attaque se limite aux postes de développement et aux
runners CI, sur des entrées que nous contrôlons. Cela justifiait la priorisation après le
périmètre runtime, pas une acceptation.

**Validation** : `pnpm validate` vert (807 tests API, 213 UI, 145 shared-types), `pnpm build`
et `pnpm --filter ui build` verts. Cette dernière vérification n'est pas optionnelle ici :
`vite` est passé de 8.0.16 à 8.3.0 et `pnpm validate` ne construit pas le bundle de production.

---

## Audit du 2026-10-02 — outillage dev/build (hors `--prod`)

Remonté lors du regroupement des bumps Dependabot mineurs et patchs. `pnpm audit --prod` était
déjà vide ; `pnpm audit` signalait 7 avis (4 high, 3 moderate), tous dans l'outillage. Les 7 sont
**corrigés**, aucun n'est accepté. État final : `No known vulnerabilities found` sur les deux
périmètres.

| Paquet | Sévérité | Avis | Installé → résolu | Levier |
|--------|----------|------|-------------------|--------|
| `brace-expansion` (v1 et v5) | 4 × high + 2 moderate | GHSA-6j4f-fj2g-mc7p, GHSA-qhr7-859c-m2p7, GHSA-q2hr-2g5m-vwhr | 1.1.18 → 1.1.21 ; 5.0.9 → 5.0.12 | re-résolution (`pnpm update -r`) |
| `fast-uri` | 1 moderate | GHSA-hrr3-gc8f-f4qj | 3.1.7 → 3.1.8 | plancher d'override relevé (`>=3.1.8 <4`) |

Chemins : `brace-expansion` via `minimatch` sous `eslint` et `@typescript-eslint` ; `fast-uri`
via `ajv` sous `@nestjs/cli`. `ajv` retenait 3.1.7 malgré un `pnpm update -r fast-uri`, d'où le
relèvement du plancher existant plutôt qu'un nouvel override.

---

## Procédure pour une nouvelle vulnérabilité

1. Lancer `pnpm audit --prod` puis `pnpm audit`, et isoler les nouveautés.
2. Déterminer le **chemin transitif exact** (`pnpm why <paquet> --prod -r`).
3. Vérifier si un bump de la **dépendance directe** corrige l'avis. Attention aux épinglages de
   version exacte (cas de `multer` dans `@nestjs/platform-express`) : un bump majeur n'y change
   rien, seul un override agit.
4. Si la plage semver directe couvre déjà le correctif → `pnpm update -r <paquet>`, sans override.
5. **Si le paquet refuse de bouger, remonter au parent avant d'ajouter un override.** Un
   `pnpm update -r <enfant>` reste sans effet quand c'est un parent qui épingle (cas de
   `@tailwindcss/postcss` sur `postcss`, de `concurrently` sur `shell-quote`) : identifier le
   parent avec `pnpm why <paquet> -r`, vérifier sa propre plage déclarée, et le bumper lui.
   C'est presque toujours préférable à un override sur l'enfant.
6. Sinon → relever le plancher dans `overrides` de `pnpm-workspace.yaml`, avec le GHSA et la
   justification en commentaire, et **borner la majeure** (`">=3.1.6 <4"`) : un plancher nu
   laisse pnpm franchir une majeure que le parent ne déclare pas. Contrôler ensuite la version
   réellement résolue, pas seulement le fait que l'audit passe.
7. Si la correction est impossible ou différée → **créer une entrée ici** : sévérité, paquet,
   chemin transitif, et justification d'acceptation vérifiée dans le code **ou** version cible
   + échéance.
8. `pnpm validate`, puis re-lancer l'audit pour confirmer. Si le bump touche la chaîne de build
   de l'UI (`vite`, `postcss`, `tailwindcss`), ajouter `pnpm --filter ui build` : `pnpm validate`
   ne construit pas le bundle de production.

Note : `minimumReleaseAge: 1440` dans `pnpm-workspace.yaml` impose un délai de 24 h après
publication avant qu'une version soit installable. Une version patchée publiée le jour même
ne sera pas résolue — ce n'est pas une erreur de configuration.

---

## Audit du 2026-10-14 — périmètre complet (devDependencies)

**État initial** : `pnpm audit --prod` propre ; `pnpm audit` → 3 vulnérabilités (1 critical, 2 high),
toutes dans l'outillage de développement ou de build, jamais présent sur le serveur déployé.
**État final** : `pnpm audit` → `No known vulnerabilities found`. Les 3 sont **corrigées** par
plancher dans `pnpm-workspace.yaml`, aucune n'est acceptée.

| Paquet | Sévérité | Avis | Chemin | Atteignabilité | Correction |
|--------|----------|------|--------|----------------|------------|
| `shell-quote` | critical | GHSA-pqg4-j6r4-53mv (injection de commande dans `quote()`) | `.>concurrently>shell-quote` | `concurrently` ne sert qu'à `pnpm start:dev` en local, sur des commandes écrites dans `package.json` | plancher `>=1.11.0` |
| `http-cache-semantics` | high | GHSA-ch52-4w7c-c8xp (fuite de cache inter-utilisateurs) | `@nestjs/cli>@swc/cli>…>got>cacheable-request` | téléchargement de binaires au `pnpm install`, pas de cache partagé | plancher `>=4.3.0` |
| `source-map-js` | high | GHSA-68fv-2mgg-jv7q (DoS de la boucle d'événements) | `@nestjs/cli>webpack>…>postcss` | build uniquement, sur nos propres sources | plancher `>=1.2.2` |

Depuis cet audit, la CI exécute `pnpm audit --prod --audit-level=high` : une alerte runtime nouvelle
bloque le pipeline tant qu'elle n'est ni corrigée ni tracée ici.

---

## Audit du 2026-11-03 — périmètre runtime et outillage

**Déclencheur** : l'étape « Audit runtime dependencies » de la CI échoue sur toutes les branches,
y compris la PR Dependabot de sécurité #261, qui ne monte que des dépendances directes.
**État initial** : `pnpm audit --prod` → 6 vulnérabilités (5 high, 1 moderate) ; `pnpm audit` → 14.
**État final** : `pnpm audit --prod` → `No known vulnerabilities found` ; `pnpm audit` → 2,
acceptées ci-dessous (outillage de développement, aucun correctif compatible).

### Runtime (`--prod`) — 6 corrigées

| Paquet | Sévérité | Avis | Chemin | Atteignabilité | Correction |
|--------|----------|------|--------|----------------|------------|
| `follow-redirects` | 3 × high | GHSA-q3jh-wrc6-jgq8, GHSA-8r9p-f939-6h3c, GHSA-mrwp-f3q8-3g9p (en-têtes sensibles transmis sur redirection) | `apps__api>@nestjs/axios>axios>follow-redirects`, `apps__ui>axios>follow-redirects` | Côté API, chaque appel aux API externes passe par axios ; aucun n'envoie d'en-tête d'authentification, l'exposition est donc faible. Côté UI, axios utilise XHR dans le navigateur, `follow-redirects` n'y est pas chargé | 1.16.0 → **1.16.2**, override `>=1.16.2 <2` : `pnpm update -r --depth Infinity` ne re-résout pas ce transitif malgré la plage `^1.16.0` d'axios |
| `body-parser` | high | GHSA-27r3-jxmh-p828 (DoS) | `apps__api>…>@nestjs/platform-express>express>body-parser` | Réelle : chaque corps JSON passe par body-parser | 2.3.0 → **2.4.0**, `pnpm update -r body-parser` (plage `^2.3.0` d'express) |
| `multer` | high | GHSA-q7qp-rjg7-q26m (DoS via `fileFilter` asynchrone après fermeture de la requête) | `apps__api>…>@nestjs/platform-express>multer` | Nulle : aucun endpoint d'upload (cf. audit du 2026-09-11) | 2.4.0 → **2.5.0**, plancher d'override relevé à `>=2.5.0 <3` : `@nestjs/platform-express` 12.1.2 épingle 2.4.0 |
| `qs` | moderate | GHSA-6pq8-jhm2-2vcw (`stringify` avec `arrayFormat: 'comma'` lève une exception) | `apps__api>…>express>body-parser>qs` | Faible : express n'appelle que `parse` | 6.16.0 → **6.17.1**, plancher relevé à `>=6.16.1` |

`@nestjs/platform-express` 12.3.2 épingle `multer` 2.5.0 : la montée de NestJS (PR #261) rendra le
plancher redondant, sans le contredire.

### Outillage de développement — 6 corrigées

| Paquet | Sévérité | Avis | Chemin | Correction |
|--------|----------|------|--------|------------|
| `zod` | high | GHSA-mrhx-c7xc-m3w5 (épuisement mémoire sur collections contraintes) | `.>eslint-plugin-react-hooks>zod` (lint) | 4.1.13 → **4.6.7**, `pnpm update -r zod` |
| `@vitest/ui` | moderate | GHSA-p458-7748-mcp3 (`server.fs.deny` mal appliqué) | `apps__api>@vitest/ui` (tests locaux) | 5.0.3 → **5.0.5** avec `vitest`, plages relevées à `^5.0.5` |
| `fast-uri` | 2 × moderate, 2 × low | GHSA-w74x-v6f9-j3xg, GHSA-wjr9-j795-jxcr, GHSA-xhq7-xmqj-769h, GHSA-333x-w4r6-6crp | `apps__api>@nestjs/cli>…>ajv>fast-uri` (build) | 3.1.8 → **3.1.9**, plancher relevé à `>=3.1.9 <4` |

### Outillage de développement — 2 acceptées

| Paquet | Sévérité | Avis | Chemin | Justification | Plan |
|--------|----------|------|--------|---------------|------|
| `minimatch` | moderate | GHSA-g3hv-75wg-m249 (DoS par amplification de `globparts`) | `.>@typescript-eslint/…>minimatch` (10.2.x), `.>eslint>@eslint/config-array>minimatch` (3.1.5) | Lint uniquement, sur les motifs de nos propres fichiers de configuration, jamais sur une entrée externe. Corrigé seulement en 11.0.1 : un override franchirait la majeure déclarée par `typescript-eslint` (`^10`) et `eslint` (`^3`) | Revoir à chaque groupe Dependabot ; lever dès que `typescript-eslint` et `eslint` acceptent `minimatch` 11 |
| `deepmerge` | low | GHSA-gcqx-w48m-w2h4 (pollution de prototype de l'objet fusionné) | `apps__api>@nestjs/cli>fork-ts-checker-webpack-plugin>deepmerge` | Build uniquement, sur les options du plugin écrites dans notre configuration. Aucune version corrigée publiée (dernière : 4.3.1, mars 2023) | Lever si `@nestjs/cli` abandonne `fork-ts-checker-webpack-plugin` ou si `deepmerge` publie un correctif |

---

## Audit du 2026-11-25 — outillage de développement

**Déclencheur** : revue du groupe Dependabot #283, prévue par le plan de l'acceptation `minimatch`
du 2026-11-03.
**État initial** (`main` avant #283) : `pnpm audit --prod` propre ; `pnpm audit` → 1 moderate
(`minimatch`, 8 chemins).
**État final** (`main` après #283) : `pnpm audit --prod` → `No known vulnerabilities found` ;
`pnpm audit` → 1 moderate (`minimatch`, 3 chemins), acceptée ci-dessous.

### Acceptations du 2026-11-03 levées

| Paquet | Avis | Motif |
|--------|------|-------|
| `minimatch` sous `@typescript-eslint` | GHSA-g3hv-75wg-m249 | `typescript-eslint` 8.73.0 déclare `minimatch` `^11.0.1` : 10.2.6 → **11.0.9** |
| `deepmerge` | GHSA-gcqx-w48m-w2h4 | Avis retiré par GitHub le 2026-11-16 : `pnpm audit` ne le remonte plus (version inchangée, 4.3.1) |

Le chemin `.>eslint>@eslint/config-array>minimatch` (3.1.5) cité le 2026-11-03 n'a jamais été
concerné : l'avis vise `>=7.0.0 <11.0.1`.

### Outillage de développement — 1 acceptée

| Paquet | Sévérité | Avis | Chemin | Justification | Plan |
|--------|----------|------|--------|---------------|------|
| `minimatch` | moderate | GHSA-g3hv-75wg-m249 (DoS par amplification de `globparts`) | `.>eslint-plugin-react>minimatch` (10.2.5), `apps__api>@swc/cli>minimatch` et `apps__api>@nestjs/cli>@swc/cli>minimatch` (10.2.6) | Lint et build uniquement, sur les motifs de nos propres fichiers, jamais sur une entrée externe ; absent du conteneur déployé | Corriger par les overrides (ci-dessous) ; revoir à chaque groupe Dependabot |

Ces deux versions 10.x ne viennent pas des parents : `eslint-plugin-react` 7.37.5 déclare `^3.1.2`
et `@swc/cli` 0.8.2 `^9.0.3`. Ce sont nos planchers nus `minimatch@<3.1.3` et
`minimatch@>=9.0.0 <9.0.7` (`pnpm-workspace.yaml`) qui leur ont fait franchir la majeure.
Borner le premier à `<4` ramène `eslint-plugin-react` en 3.1.5, hors de la plage vulnérable.
Pour `@swc/cli`, aucune 9.x ni 10.x n'est corrigée (correctif en 11.0.1 seulement) : relever son
plancher à `>=11.0.1`, ou attendre un `@swc/cli` qui déclare `minimatch` 11.

---

## Audit du 2026-12-04 — outillage de développement

**Déclencheur** : revue des groupes Dependabot #290 et #294, prévue par le plan de l'acceptation
`minimatch` du 2026-11-25.
**État initial** (`main` avant #294) : `pnpm audit --prod` propre ; `pnpm audit` → 5 (1 critical,
1 high, 3 moderate).
**État final** : `pnpm audit --prod` et `pnpm audit` → `No known vulnerabilities found`.

### Outillage de développement — 5 corrigées

| Paquet | Sévérité | Avis | Chemin | Correction |
|--------|----------|------|--------|------------|
| `cross-spawn` | critical, high | GHSA-ghv9-86vm-4v8m (injection de commande via fichier batch), GHSA-m6qr-m48x-3xhh (injection d'argument) | `.>eslint>cross-spawn`, `apps__api>cross-env>cross-spawn`, `apps__api>@swc/cli>…>execa>cross-spawn` | Windows uniquement. 7.0.6 → **7.1.2** par Dependabot (#294) |
| `minimatch` | 2 × moderate | GHSA-g3hv-75wg-m249 (DoS par amplification de `globparts`), GHSA-c859-jr93-m5j4 (`escape()` imprécis) | `.>eslint-plugin-react>minimatch` (10.2.5) | Plancher `minimatch@<3.1.3` borné à `<4` : 10.2.5 → **3.1.5**, hors des deux plages (`>=7.0.0`) |
| `minimatch` | 2 × moderate | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 | `apps__api>@swc/cli>minimatch`, `apps__api>@nestjs/cli>@swc/cli>minimatch` (10.2.6) | Override `@swc/cli>minimatch` `>=11.0.8 <12` : 10.2.6 → **11.0.9** ; plancher `minimatch@>=9.0.0 <9.0.7` borné à `<10` |
| `terser` | moderate | GHSA-6jpm-p5cq-9q44 (fuite du `sourcesContent` des sourcemaps d'entrée) | `apps__api>@nestjs/cli>webpack>terser-webpack-plugin>terser`, `apps__ui>vite>terser` (18 chemins) | Override `>=5.51.3 <6`, dans la majeure déclarée par webpack et vite : 5.48.0 → **5.51.4** |

### Acceptation du 2026-11-25 levée

| Paquet | Avis | Motif |
|--------|------|-------|
| `minimatch` | GHSA-g3hv-75wg-m249 | Corrigé par les overrides ci-dessus, comme le prévoyait son plan |

`@swc/cli` 0.8.2, dernière version publiée, déclare `minimatch` `^9.0.3` et aucune 9.x n'est
corrigée : l'override franchit la majeure. Risque nul en pratique : `@swc/cli` n'appelle que
`minimatch()`, inchangé en v11, et ni un script ni le build Nest (builder `tsc`) ne l'exécutent ;
vitest compile par `@swc/core`. À retirer quand `@swc/cli` déclarera `minimatch` 11.

Borner le plancher v3 ramène aussi `fork-ts-checker-webpack-plugin` (qui déclare `^3.0.4`) de
11.0.9 à 3.1.5 : il revient dans sa majeure, hors des deux plages vulnérables.

---

## Audit du 2026-12-09 — outillage de développement

**Déclencheur** : revue du groupe Dependabot #300 ; avis publié le 2026-12-04 (alerte Dependabot
172 sur `main`).
**État initial** (`main` après #300) : `pnpm audit --prod` propre ; `pnpm audit` → 1 low
(`minimatch`, 8 chemins).
**État final** : `pnpm audit --prod` et `pnpm audit` → `No known vulnerabilities found`.

### Outillage de développement — 1 corrigée

| Paquet | Sévérité | Avis | Chemin | Correction |
|--------|----------|------|--------|------------|
| `minimatch` | low | GHSA-3924-r96c-gp9w (cache partagé des motifs empoisonnable par une clé `__proto__` dans les options) | `.>@typescript-eslint/…>typescript-estree>minimatch`, `apps__api>@swc/cli>minimatch`, `apps__api>@nestjs/cli>@swc/cli>minimatch` (11.0.9) | Override `minimatch@>=11.0.0 <11.0.10` `>=11.0.10 <12` et plancher de `@swc/cli>minimatch` relevé à `>=11.0.10` : 11.0.9 → **11.0.11** |

L'avis vise `>=11.0.6 <=11.0.9`, plage où tombait le plancher `>=11.0.8` posé le 2026-12-04.
`typescript-eslint` déclare `^11.0.1`, qui couvre le correctif, mais `pnpm update -r minimatch`
ne re-résout pas ce transitif : d'où l'override, borné à la majeure. À retirer quand
`typescript-eslint` déclarera `minimatch` `>=11.0.10`.

Lint et outillage de build uniquement, sur nos propres motifs et sans option venue de
l'extérieur ; absent du conteneur déployé.
