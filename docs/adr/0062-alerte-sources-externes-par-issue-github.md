# ADR-0062 : Une source externe en panne ouvre une issue GitHub

**Date** : 2026-12-09
**Statut** : Accepté

## Contexte

En décembre 2026, trois pannes d'API externes ont été trouvées à la main, parfois des mois après
leur début : la route GéoRisques `/ppr` retirée depuis août, un 404 « aucun résultat » de `/old`
lu comme une panne, et trois routes API Carto Nature retirées. Aucune n'a déclenché d'alerte.

Un monitoring existait pourtant (`API_MONITORING_ENTRIES`, `ApiMonitoringService`, page
`/donnees-utilisees`, workflow quotidien `api-monitoring.yml`). Trois trous expliquent le silence :

1. une réponse 4xx était classée `up` (corrigé par l'ADR-0060 et sa PR) ;
2. le workflow n'écrivait qu'un `::warning::` dans le journal Actions, que personne ne lit ;
3. il y avait une sonde par API et non par route, hors API Carto Nature (une par route depuis
   l'ADR-0061) : celle du cadastre visait une route (`/cadastre/commune`) que l'adapter
   n'appelle pas, celle de l'itinéraire `getcapabilities`.

## Décision

> Nous sondons chaque route appelée par un adapter d'enrichissement, et le workflow quotidien
> tient une issue GitHub par source en panne en production : ouverte à la panne, fermée seule au
> retour à la normale.

- **Une sonde par route.** `API_MONITORING_ENTRIES` passe de 29 à 38 sondes. Le garde-fou
  `api-monitoring.config.spec.ts` lit les sources des adapters (littéraux de chemin, URL
  absolues, couches WFS) et casse si une route n'a pas de sonde, ou si une sonde vise une route
  que son adapter n'appelle pas. Chaque sonde reprend les paramètres de l'adapter et un point
  de test qui a un résultat (`/old` et `/rga` à Langlade).
- **Contrôle de forme.** Chaque sonde déclare `reponseAttendue` : un tableau, ou un objet
  portant la clé, non nulle, que l'adapter lit (`features`, `data`, `results`…). Un 200 sans cette forme est
  classé `down` : une page de maintenance ou un changement de format ne passe plus pour un succès.
- **Issues.** `.github/scripts/alertes-donnees-externes.mjs` relève l'API puis synchronise les
  issues, reconnues par un marqueur caché dans leur corps (type d'alerte et clé de la source) :
  - une 4xx ou un format inattendu ouvre l'issue au premier relevé ; un 5xx, un 408, un 429, un
    délai dépassé ou une erreur réseau seulement si le relevé précédent était déjà en panne ;
  - issue déjà ouverte : rien n'est écrit tant que la panne dure, l'état du jour est sur la page ;
  - la sonde répond de nouveau, ou a été retirée du registre : note puis fermeture.
- **Périmètre.** Production seulement. Le staging reste relevé pour sa page, sans issue : il
  interroge les mêmes fournisseurs et doublerait chaque alerte. Le statut `slow` n'ouvre rien et
  ferme une issue ouverte : la source répond, les adapters tolèrent 5 à 15 s, et la lenteur varie
  d'un jour à l'autre.
- **Deux alertes de plus, même mécanique.** Un référentiel dont la table est vide en production
  (`GET /api/donnees-externes/imports`, libellé `referentiel-vide`) et un relevé de production
  impossible (API injoignable, jeton refusé, relevé des référentiels en échec, variable ou
  secret absent), sans quoi le monitoring pourrait s'éteindre en silence.
- **Permissions.** `issues: write` sur le seul job de production, `contents: read` pour lire le
  script. Une issue ne contient que des champs déjà publics (`GET /api/donnees-externes/apis`).

## Options envisagées

### Option A — Issues tenues par le workflow existant (retenue)

- Avantages : aucun nouveau service ni secret ; l'issue vit là où se fait le correctif, avec
  l'adapter et l'URL à rejouer ; une seule mesure alimente la page et l'alerte ; logique testée
  hors GitHub (`pnpm test:workflows`).
- Inconvénients : une alerte par jour au mieux ; une issue ne réveille personne.

### Option B — Faire échouer le job (notification GitHub par e-mail)

- Avantages : une ligne à changer.
- Inconvénients : GitHub ne prévient que le dernier auteur du workflow ; un job rouge chaque jour
  pendant une panne longue ne dit ni ce qui a changé ni ce qui est rétabli.

### Option C — Service de supervision tiers ou second jeu de tests d'intégration

- Avantages : fréquence plus fine, astreinte possible.
- Inconvénients : un second système à tenir en phase avec les adapters, donc le même risque de
  dérive que celui qui a causé les pannes ; chaque sonde BDNB supplémentaire entame le quota de
  10 000 appels par mois.

## Conséquences

### Positives

- Une route retirée ou un format modifié se voit le lendemain, avec de quoi corriger.
- Ajouter une route à un adapter sans la sonder casse `pnpm test`.
- Une panne passagère (un relevé isolé en 5xx ou hors délai) n'ouvre rien.

### Négatives / Risques

- Le garde-fou lit des littéraux : une route construite autrement (concaténation de variables,
  valeur d'environnement) lui échappe. Écrire chaque route en littéral commençant par `/`, comme
  `GEORISQUES_ENDPOINTS` et `ENEDIS_ROUTES`.
- La forme n'est contrôlée qu'au premier niveau : un champ renommé à l'intérieur d'un objet, ou
  une couche vidée de ses données, reste invisible (cf. `docs/SUJETS-A-TRAITER.md`).
- 38 requêtes par relevé au lieu de 29, dont une seule vers la BDNB (garde-fou dédié).
- Supprimer le marqueur du corps d'une issue la fait ignorer : une seconde issue serait ouverte.
- Une issue ouverte ne reçoit aucun rappel : rappels hebdomadaires et note de changement de
  panne ont été retirés après revue, trop de mécanique pour l'équipe. Une panne longue se suit
  dans la liste des issues ouvertes.

### Migration

- Le premier relevé après déploiement ouvre une issue pour chaque sonde alors en panne.
- Tester sans toucher aux vraies issues : `pnpm test:workflows`, ou le script en local sur un
  faux dépôt d'issues (`--github-local`, cf. doc d'exploitation).

## Liens

- Registre et garde-fou : `apps/api/src/donnees-externes/api-monitoring.config.ts`,
  `api-monitoring.config.spec.ts`, `api-monitoring.service.ts`
- Alerte : `.github/workflows/api-monitoring.yml`, `.github/scripts/alertes-donnees-externes.mjs`
- Modèle d'issue dédoublonnée : `.github/workflows/zones-contrainte-enr-rappel.yml`
- Exploitation : `docs/ops/monitoring-sources-externes.md`
- ADR-0060 (4xx classé en panne), ADR-0050 (imports au déploiement), ADR-0052 (quota BDNB)
