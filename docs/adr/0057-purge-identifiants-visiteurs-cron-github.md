# ADR-0057 : Durées de vie et purge de l'identifiant visiteur, déclenchée par GitHub Actions

**Date** : 2026-12-04
**Statut** : Accepté

## Contexte

L'ADR-0018 a introduit un identifiant visiteur (UUID en `localStorage`, clé
`mutafriches_visitor_id`), écrit dans `evenements_utilisateur.visitor_id` et
`evaluations.utilisateur_id`. Sa durée de conservation restait « à documenter » : la politique de
confidentialité annonçait 36 mois « provisoires », sans purge, et l'identifiant n'expirait jamais
dans le navigateur.

Pour qu'une mesure d'audience soit dispensée de consentement, la CNIL recommande (lignes
directrices cookies du 17/09/2020, recommandation consolidée de janvier 2026) :

- une durée de vie du traceur de **13 mois**, sans prolongation à chaque visite ;
- une conservation des informations collectées de **25 mois** au plus.

L'identifiant n'est ni un nom ni une adresse, mais c'est un identifiant en ligne persistant : une
donnée pseudonyme au sens du RGPD. Au 2026-12-04, le plus ancien date du 2026-06-29 (8 994
événements, 507 évaluations) : la première purge réelle aura lieu fin juillet 2028.

Toutes les tâches planifiées du projet tournent déjà dans GitHub Actions (pré-chauffe des
partenaires, monitoring des APIs, rappel mensuel Enedis) ; aucune ne vit chez Scalingo.

## Décision

> Nous effaçons chaque jour l'identifiant visiteur des lignes de plus de 25 mois, par un cron
> GitHub Actions qui appelle une route protégée par le jeton `X-Refresh-Token`, et nous
> renouvelons l'identifiant dans le navigateur 13 mois après sa création.

- **Base** : `POST /api/conservation/identifiants-visiteurs/purge` passe à NULL
  `evenements_utilisateur.visitor_id` (`date_creation`) et `evaluations.utilisateur_id`
  (`date_calcul`) antérieurs à la date limite. Les lignes restent : KPI publics et Metabase
  gardent leurs effectifs, seul le lien entre visites disparaît.
- **Durée** : `DUREE_CONSERVATION_VISITEUR_MOIS`, 25 par défaut, **plafonnée à 25** par la
  validation (`env.validation.ts`) ; on peut la raccourcir, jamais dépasser la CNIL. La route ne
  prend aucun paramètre : un appelant ne peut pas élargir la purge.
- **Navigateur** : la date de création est stockée sous `mutafriches_visitor_id_cree_le`.
  Un identifiant déployé avant cette date (sans date) est daté du 2026-06-24, mise en production
  de l'ADR-0018 : borne sûre, qui évite de renouveler tous les identifiants le même jour.
- **Déclenchement** : `.github/workflows/purge-identifiants-visiteurs.yml`, chaque jour à 03:00
  UTC, production et staging, relançable à la main.
- **Jeton** : celui du monitoring (`API_REFRESH_TOKEN`), dont le guard passe dans
  `shared/guards/` pour servir les deux routes. Même appelant, même portée : des tâches de
  maintenance idempotentes, sans lecture de donnée.
- **Constantes** : 13 et 25 mois vivent dans `packages/shared-types/src/evenements/conservation.ts`,
  lues par l'API, la rotation du navigateur et la politique de confidentialité, qui ne peut donc
  plus diverger du code.

## Options envisagées

### Option A — Cron GitHub Actions et route protégée par jeton (retenue)

- Avantages : un seul endroit pour toutes les tâches planifiées ; même schéma que
  `api-monitoring.yml` ; historique et relance manuelle dans l'onglet Actions ; ni dépendance ni
  nouveau secret.
- Inconvénients : une route de plus, exposée sur Internet ; GitHub peut retarder un cron
  planifié et le désactive après 60 jours sans activité sur le dépôt.

### Option B — Planificateur Scalingo (`cron.json`)

- Avantages : conteneur ponctuel avec accès direct à la base, aucune route exposée.
- Inconvénients : un second lieu de planification, que personne ne regarde ; tourne aussi sur
  chaque review app ; nouveau fichier d'infrastructure.

### Option C — Étape du `postdeploy`

- Avantages : rien à ajouter.
- Inconvénients : sans déploiement, pas de purge : l'effacement dépendrait du rythme des PR.

### Option D — `@nestjs/schedule` dans le processus web

- Avantages : tout reste dans l'application.
- Inconvénients : nouvelle dépendance ; s'exécute autant de fois qu'il y a de conteneurs web.

## Conséquences

### Positives

- Les durées affichées dans la politique de confidentialité sont appliquées par le code.
- La route ne lit ni ne renvoie aucune donnée : un jeton divulgué permet au pire de lancer une
  purge qui aurait de toute façon lieu le jour même.
- Idempotent : un passage manqué est rattrapé le lendemain sans effet de bord.

### Négatives / Risques

- La récurrence d'un visiteur ne se mesure plus au-delà de 13 mois : après renouvellement, il
  compte comme nouveau. Une mesure de récurrence doit porter sur une fenêtre plus courte.
- Les sauvegardes Scalingo et les dumps locaux (`pnpm db:restore`) gardent les identifiants
  jusqu'à leur propre rotation.
- Si GitHub désactive le cron (dépôt inactif 60 jours), la purge s'arrête sans alerte : le
  réactiver depuis l'onglet Actions.
- Les autres conditions de l'exemption CNIL (mécanisme d'opposition notamment) ne sont pas
  traitées ici : voir `docs/SUJETS-A-TRAITER.md`.

### Migration

- Aucune migration de schéma. Rien à configurer : le secret `API_REFRESH_TOKEN` et les variables
  `PROD_API_URL` / `STAGING_API_URL` existent déjà pour le monitoring.
- Les identifiants déjà dans les navigateurs seront tous renouvelés au plus tard le 2027-07-24.

## Liens

- API : `apps/api/src/conservation/`, `apps/api/src/shared/guards/api-refresh-token.guard.ts`,
  `apps/api/src/config/env.validation.ts`
- UI : `apps/ui/src/shared/services/api/identifiant-visiteur.ts`,
  `apps/ui/src/features/legal/pages/PolitiqueConfidentialitePage.tsx`
- Workflow : `.github/workflows/purge-identifiants-visiteurs.yml`
- ADR liés : ADR-0018 (identifiant visiteur), ADR-0051 (jeton comparé en temps constant)
- CNIL : [Cookies : solutions pour les outils de mesure d'audience](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies-solutions-pour-les-outils-de-mesure-daudience)
