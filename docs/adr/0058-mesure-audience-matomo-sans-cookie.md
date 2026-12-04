# ADR-0058 : Mesure d'audience Matomo sans cookie, limitée au trafic

**Date** : 2026-12-04
**Statut** : Accepté

## Contexte

Mutafriches mesure déjà son usage par une collecte interne : `useEventTracking` envoie des
événements à `POST /evenements`, stockés dans `evenements_utilisateur` et lus par Metabase
(ADR-0018, ADR-0057). Cette collecte suit le parcours d'analyse étape par étape, les interactions
de la page résultats et les pages partenaires, avec un identifiant visiteur de 13 mois.

Elle ne dit rien du trafic lui-même : pages consultées hors parcours, sites d'où viennent les
visiteurs, moteurs de recherche, appareils, géographie, pages d'entrée et de sortie. Les startups
beta.gouv.fr mesurent ces éléments avec l'instance Matomo commune, `stats.beta.gouv.fr`.

Le projet Odicé (beta.gouv.fr, React sans backend) a intégré Matomo avec un wrapper d'une trentaine
de lignes autour de `window._paq`, sans cookie, inerte hors production. Mutafriches en reprend le
principe, avec quatre différences de contexte :

- les événements métier ont déjà leur collecte et leurs tableaux de bord ;
- l'UI est embarquée en iframe chez des intégrateurs (Bénéfriches), avec une URL de retour en
  paramètre (`callbackUrl`) ;
- l'UI n'utilise pas Zod, et ses tests Vitest tournent sans DOM (`environment: "node"`) ;
- le parcours d'analyse occupe une page par étape : un entonnoir Matomo peut se définir sur les URL.

## Décision

> Nous mesurons le trafic avec Matomo (`stats.beta.gouv.fr`), sans cookie et sans aucun
> événement, par un wrapper maison autour de `window._paq`. Les événements restent dans
> `evenements_utilisateur`, lus par Metabase.

- **Trafic seulement** : une page vue à chaque changement de route, plus les liens sortants et
  téléchargements (`enableLinkTracking`). Aucun `trackEvent`, aucune dimension personnalisée.
- **Sans cookie** (`disableCookies`), poussé avant la première page vue.
- **Pas de recoupement** : ni `visitor_id`, ni `session_id`, ni identifiant d'évaluation ne part
  vers Matomo. C'est une condition de l'exemption de consentement, et `GET /evaluation/:id` est
  public.
- **URL filtrée** : chemin plus une liste blanche de paramètres (`onglet`, `vue`, `mtm_*`, `pk_*`).
  `callbackUrl`, `integrator`, `source` et `ref` ne partent jamais.
- **Coupé dans une iframe** (`isRunningInIframe()`) : le visiteur est sur le site de l'intégrateur
  et ne voit pas notre politique de confidentialité.
- **Inerte par défaut** : envoi seulement en build de production avec `VITE_MATOMO_URL` (https) et
  `VITE_MATOMO_SITE_ID` (numérique). Une valeur invalide désactive Matomo avec un
  `console.warn`, sans lever. `VITE_DEBUG_MATOMO=true` trace les pages vues en console sans rien
  envoyer.
- **Production seulement** : les deux variables ne sont posées que sur l'app Scalingo de
  production. La preprod et les review apps compilent aussi en mode production, mais sans
  variables, donc sans envoi.

Code : `apps/ui/src/shared/analytics/` (`matomo.config.ts`, `matomo.utils.ts`,
`matomo.client.ts`, `Matomo.tsx`), monté dans `App.tsx` avant `<Routes>`.

## Options envisagées

### Option A — Wrapper maison, trafic seulement (retenue)

- Avantages : aucune dépendance ; tout le contrôle sur ce qui part (URL filtrée, rien en iframe) ;
  une seule source de vérité par indicateur (Matomo pour le trafic, Metabase pour l'usage).
- Inconvénients : l'entonnoir Matomo ne voit que les URL, pas les étapes internes d'une page ; la
  conversion par site de provenance se lit dans Matomo, pas croisée avec les événements.

### Option B — Bibliothèque `@jonkoops/matomo-tracker-react` ou `@socialgouv/matomo-next`

- Avantages : API toute faite.
- Inconvénients : `matomo-next` suppose le routeur Next.js ; l'autre n'apporte presque rien au-delà
  de `_paq.push` et ajoute une dépendance à auditer.

### Option C — Recopier dans Matomo tout ou partie des événements de `track()`

- Avantages : conversion par site de provenance et par appareil, entonnoirs dans Matomo.
- Inconvénients : deux sources pour un même indicateur, qui divergent (Matomo est sous-estimé par
  les bloqueurs) ; une liste d'événements à maintenir des deux côtés. Écartée pour l'instant : à
  rouvrir si un besoin de croisement trafic × usage apparaît.

### Option D — Configuration au runtime (route `GET /config` ou injection dans `index.html`)

- Avantages : changer d'identifiant de site sans recompiler.
- Inconvénients : une route et du code de plus pour une valeur qui ne change presque jamais ; un
  redéploiement suffit.

## Conséquences

### Positives

- Trafic, provenance et appareils disponibles sans bandeau de consentement ni cookie.
- Un entonnoir `/analyser` → `/enrichissement` → `/qualification/*` → `/resultats` se configure
  dans Matomo sans code.
- Aucun impact sur la base ni sur Metabase.

### Négatives / Risques

- Sans cookie, les visiteurs uniques sont approximatifs (regroupement sur 24 h côté Matomo) : la
  récurrence se mesure dans Metabase, par `visitor_id`.
- Chiffres sous-estimés : les extensions de confidentialité bloquent une partie des appels.
- Toutes les pages ont le titre « Mutafriches » : le rapport Matomo des titres de pages ne sert à
  rien, lire le rapport par URL.
- Les variables étant figées au build, en changer impose un redéploiement.
- L'exemption de consentement suppose aussi une configuration de l'instance : adresse IP tronquée
  (2 octets), données brutes supprimées au-delà de 25 mois. À vérifier sur `stats.beta.gouv.fr`.
- La future CSP (`docs/SUJETS-A-TRAITER.md`) devra autoriser `stats.beta.gouv.fr` en `script-src`
  et `connect-src`.

### Migration

Créer le site sur `stats.beta.gouv.fr`, poser `VITE_MATOMO_URL` et `VITE_MATOMO_SITE_ID` sur l'app
Scalingo de production, redéployer.

## Liens

- Documentation : [`docs/analytics-tracking.md`](../analytics-tracking.md), section « Deux
  mesures, deux usages »
- ADR liés : [ADR-0018](./0018-identifiant-visiteur-anonyme-persistant.md),
  [ADR-0051](./0051-durcissement-http-helmet-cors-bypass-dev-explicite.md),
  [ADR-0057](./0057-purge-identifiants-visiteurs-cron-github.md)
- Politique de confidentialité :
  `apps/ui/src/features/legal/pages/PolitiqueConfidentialitePage.tsx`
