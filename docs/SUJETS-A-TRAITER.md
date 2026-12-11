# Sujets à traiter

> Sujets écartés d'une PR (retour de revue hors périmètre, arbitrage en attente, rattrapage à
> mesurer d'abord), chacun avec son préalable. L'entrée est retirée par la PR qui le traite
> (cf. `CLAUDE.md`, « Découpage et livraison d'une feature »).

Format d'une entrée :

```markdown
### Titre court
- **Origine** : PR, ADR ou revue d'où vient le sujet
- **Écarté parce que** : raison du report
- **Préalable** : ce qui doit être vrai avant de s'y attaquer
```

---

## Dépendances et outillage

### Passage à NestJS 12

- **Origine** : #227 (anciennes #199, #201–#203, #206, #207), PR groupée #231
- **Écarté parce que** : majeure à passer d'un bloc sur les 8 paquets `@nestjs/*`
- **Préalable** : groupe Dependabot `nestjs` (fait, #229) ; reprendre #231

### Passage à Vitest 5

- **Origine** : #227 (anciennes #200, #205), PR groupée #232
- **Écarté parce que** : majeure à passer d'un bloc (`vitest` + `@vitest/*`)
- **Préalable** : groupe Dependabot `vitest` (fait, #229) ; reprendre #232

### `@types/node` 26

- **Origine** : #191 (ancienne #166), revient en #234
- **Écarté parce que** : le runtime cible reste Node 24 (`engines`, `.node-version`)
- **Préalable** : décision de passer le runtime à Node 26

### Migration `moduleResolution` vers `nodenext`

- **Origine** : ADR-0022 (bump TypeScript 6)
- **Écarté parce que** : bump minimal retenu, dépréciations silencées par `ignoreDeprecations: "6.0"`
- **Préalable** : avant TypeScript 7.0 ; PR dédiée + ADR. Côté `apps/ui`, seul `baseUrl` est à retirer

### Bornes hautes des overrides `piscina` et `diff`

- **Origine** : audit du 2026-09-11 (`docs/security/vulnerabilites-acceptees.md`)
- **Écarté parce que** : planchers nus qui résolvent en `piscina` 5.2.0 et `diff` 9.0.0, sans incident depuis juin 2026 ; rétrograder était plus risqué
- **Préalable** : prochaine intervention sur ces paquets (`pnpm-workspace.yaml`)

## Exploitation et mesures

### Temps de réponse d'un site de 55 parcelles

- **Origine** : #220, #221
- **Écarté parce que** : le test préprod (site Setec) a d'abord buté sur une 413, corrigée par #221 ; le temps de réponse n'a jamais été mesuré
- **Préalable** : rejouer le calcul en préprod et vérifier qu'il reste sous le délai du routeur Scalingo

### Sondes qui vérifient un résultat, pas seulement une forme

- **Origine** : ADR-0062 (alerte par issue GitHub)
- **Écarté parce que** : la sonde contrôle le statut HTTP et la clé de premier niveau ; une couche vidée de ses données ou un champ renommé plus bas répond toujours « conforme ». Sur 38 sondes, la plupart visent Paris, où plusieurs routes ne renvoient aucun objet (ZNIEFF, PNR, cavités…)
- **Préalable** : choisir pour chaque route un point de test stable qui a un résultat, puis exiger une liste non vide et les champs lus par l'adapter

### Sondes qui rejouent la requête et le délai de l'adapter

- **Origine** : revue de la PR #305 (ADR-0062)
- **Écarté parce que** : trois sondes s'écartent de l'appel métier. Les deux sondes ZAER font un `GET` sans filtre spatial, l'adapter un `POST` XML avec un filtre `Intersects` (ADR-0038) ; les sondes Enedis lisent une ligne (`size=1`) sans le filtre `geo_distance` dont dépend le calcul des distances ; la sonde IGN WFS est coupée à 5 s quand l'adapter en tolère 30. Dans les deux premiers cas la sonde peut rester verte alors que l'enrichissement échoue, dans le troisième ouvrir une issue alors qu'il aboutit. Le monitoring ne sait envoyer qu'un corps JSON et n'a qu'un délai commun
- **Préalable** : permettre à une sonde d'envoyer un corps XML et de déclarer son délai, puis reprendre la requête de chaque adapter sur un point de test

### Comptage d'un référentiel : distinguer zéro d'une erreur

- **Origine** : revue de la PR #305 (ADR-0062)
- **Écarté parce que** : `countRowsInTable` (`imports.service.ts`) renvoie 0 quand le `COUNT(*)` échoue. Une erreur de lecture sur une table remplie s'affiche « vide » sur la page et ouvre une issue `referentiel-vide` qui propose de relancer l'import. Corriger demande de rendre `rowsInDb` nullable dans les types partagés, l'API et la page
- **Préalable** : aucun ; à faire si une issue `referentiel-vide` s'ouvre sur une table remplie

### Fraîcheur du relevé précédent dans la confirmation d'une panne

- **Origine** : revue de la PR #305 (ADR-0062)
- **Écarté parce que** : une panne peut-être passagère (5xx, délai dépassé) n'ouvre une issue que si le relevé précédent était déjà en panne, sans contrôle de sa date (`checkedAt`). Après plusieurs jours sans relevé, un ancien état en panne confirme à tort ; un relevé manuel intermédiaire au vert retarde l'ouverture d'un jour
- **Préalable** : constater un faux positif ou un retard réel en production avant d'ajouter une fenêtre de fraîcheur

### Un appel en échec lu comme une absence, hors API Carto Nature

- **Origine** : ADR-0061 (trois routes en 404 lues comme « aucune zone » depuis novembre 2025) et #302 (`/ppr` retirée, PPR lu comme absent six mois)
- **Écarté parce que** : seul le service Nature a été corrigé. Les autres services d'enrichissement (GéoRisques, API Carto GPU, Enedis, IGN, ZAER, service public) n'ont pas été relus : un adapter en échec peut encore y produire `false`, `null` ou une liste vide, donc un critère scoré et compté comme renseigné, au lieu d'un champ absent et d'une source échouée
- **Préalable** : relire chaque service de `apps/api/src/enrichissement/services/` et vérifier qu'un `success: false` de l'adapter mène à `undefined`, `sourcesEchouees` et `champsManquants` ; un test « échec de l'adapter » par service

### Sources externes hors adapters non sondées

- **Origine** : ADR-0062 ; le garde-fou ne lit que `apps/api/src/enrichissement/adapters/`
- **Écarté parce que** : hors enrichissement. Restent sans sonde l'API Données foncières du Cerema (`cartofriches/`, instance de préproduction), le géocodage inverse de la BAN (`partenaires/ban-reverse.util.ts`) et les téléchargements des scripts d'import (data.gouv.fr, France Chaleur Urbaine)
- **Préalable** : décider si une panne de ces sources mérite une issue ; étendre alors le registre et le garde-fou à ces dossiers

### Alerter sur un import en échec dont la table n'est pas vide

- **Origine** : ADR-0062 ; seule une table vide ouvre une issue `referentiel-vide`
- **Écarté parce que** : un import en échec (`hasFailedImport`) sur une table déjà remplie laisse un millésime ancien mais utilisable, et le statut `failed` reste affiché jusqu'au prochain import réussi
- **Préalable** : savoir distinguer un échec récent d'un ancien (date du dernier import réussi par référentiel)

### Alerte sur le taux d'échec réel des sources

- **Origine** : PR #306, fermée sans fusion en décembre 2026 (deuxième de la pile ouverte par #305)
- **Écarté parce que** : reporté, sans urgence. Le relevé quotidien compterait par source les enrichissements réels en échec (`enrichissements.sources_echouees`) et ouvrirait une issue à 30 % d'échec sur au moins 20 appels, deux relevés de suite : c'est ce qui aurait signalé un quota BDNB épuisé, que les sondes ne voient pas
- **Préalable** : aucun. La branche `feat/alerte-taux-echec-sources` est supprimée : la restaurer depuis la PR (dernier commit `7521d166`), la rebaser sur `main`, puis renuméroter son ADR (0063 dans la branche) et refaire le bump de version

### Sites témoins rejoués par les vrais adapters

- **Origine** : PR #307, fermée sans fusion en décembre 2026 (troisième de la pile, au-dessus de #306)
- **Écarté parce que** : reporté, sans urgence. Six parcelles de référence seraient enrichies chaque jour sans cache ni trace, puis comparées à leurs valeurs attendues : seul contrôle capable de voir une source qui se dit réussie et répond faux (routes API Carto Nature en 404 lues comme « aucune zone », ADR-0061)
- **Préalable** : reprendre d'abord l'alerte sur le taux d'échec, dont cette PR dépend. La branche `feat/alerte-sites-temoins` est supprimée : la restaurer depuis la PR (dernier commit `e6a4bae2`, qui contient aussi #306), puis renuméroter son ADR (0064 dans la branche)

### Retirer `ALLOWED_INTEGRATOR_ORIGINS`

- **Origine** : ADR-0055 (registre des intégrateurs en base)
- **Écarté parce que** : la variable n'est plus lue que par `integrateurs:synchroniser`, qui
  reprend ses origines dans la table `integrateurs` au premier déploiement
- **Préalable** : vérifier sur chaque environnement que chaque origine figure en `actif`
  (`pnpm integrateurs:lister`), `env-unset` sur les deux applications, puis retirer la variable
  de `env.validation.ts`, `app.config.ts`, `.env.example` et de la reprise

### Renommer les intégrateurs repris

- **Origine** : ADR-0055
- **Écarté parce que** : la reprise ne connaît que l'origine ; les intégrateurs API repris ont
  leur hôte pour nom de structure et le type « autre »
- **Préalable** : `UPDATE integrateurs SET structure = …, type_structure = …` sur chaque
  environnement, une fois

### Imports et seeds manuels à confirmer par environnement

- **Origine** : #189 (`db:qpv:import` puis pré-chauffe), #213 (`db:zones-contrainte-enr:import`), ZAE (`db:zae:import`), #208 (`db:partenaires:seed` puis pré-chauffe), #217 (origines Bénéfriches, désormais dans la table `integrateurs`, ADR-0055)
- **Écarté parce que** : non lancés par le `postdeploy`, à exécuter à la main
- **Préalable** : vérifier en base préprod et prod que chaque référentiel est présent

## Intégrateurs et statistiques

### Prévenir Bénéfriches du changement de dénominateur de fiabilité

- **Origine** : #189, puis #213 (poids total passé à 33 en v1.15)
- **Écarté parce que** : communication hors code, aucune trace d'envoi
- **Préalable** : aucun ; annoncer le poids total courant (33)

### Statistiques Metabase sur `rang` à ventiler par `version_algorithme`

- **Origine** : #223 (critères excluants, v1.16)
- **Écarté parce que** : le classement change de sens avec les exclusions ; adaptation des questions Metabase hors PR
- **Préalable** : recenser les questions qui lisent `rang`

### Aligner `/statistiques` sur les définitions Metabase V2

- **Origine** : refonte du dashboard Metabase « Statistiques publiques - V2 » (septembre 2026)
- **Écarté parce que** : refonte faite côté Metabase seulement ; `apps/api/src/stats/stats.service.ts` garde les anciennes définitions (ni filtre cache, ni filtre démo, parcelles multi-sites non dépliées)
- **Préalable** : reprendre le périmètre commun du dashboard (`evaluation_source_id IS NULL`, hors `demo`/`mutafriches`, `unnest` des `site_id`)

### Droit d'opposition à la mesure d'audience

- **Origine** : ADR-0058 (Matomo sans cookie) ; la mesure interne par `visitor_id` (ADR-0057) n'en offre pas non plus
- **Écarté parce que** : arbitrage en attente ; la politique de confidentialité n'indique que l'effacement des données du site
- **Préalable** : décider s'il faut un lien d'opposition (module d'opt-out Matomo, et équivalent pour `visitor_id`) et où l'afficher

## Algorithme et enrichissement

### Réactivation de `distanceIte`

- **Origine** : v1.9 (`apps/api/src/evaluation/services/algorithme/versions/v1.9.ts`)
- **Écarté parce que** : critère désactivé temporairement (poids 0,5)
- **Préalable** : validation du Cerema

### Résultat dégradé qui remplace un résultat complet en cache

- **Origine** : ADR-0045
- **Écarté parce que** : noté comme « un chantier distinct » ; une panne de source reste en cache 24 h
- **Préalable** : choisir la règle de remplacement (ne pas écraser un enrichissement plus complet)

### Réutilisation du fichier Enedis des zones de contrainte EnR

- **Origine** : ADR-0046
- **Écarté parce que** : fichier téléchargé à la main et commité sur un dépôt public, conditions de réutilisation non confirmées
- **Préalable** : contact Enedis ; demander aussi une diffusion en open data pour automatiser l'import

### ZAE en outre-mer

- **Origine** : ADR-0049
- **Écarté parce que** : les 431 zones d'activité des départements 97x sont stockées dans Fusac avec des coordonnées hors Lambert-93 malgré le SRID déclaré ; le critère reste indisponible (donc hors fiabilité) pour ces sites
- **Préalable** : identifier la projection réelle de chaque territoire dans le GeoPackage, reprojeter, vérifier sur un site connu, puis retirer le filtre `NOT LIKE '97%'` et la garde du service

### Couverture de l'outre-mer par les sources d'enrichissement

- **Origine** : correctif du code INSEE des parcelles d'outre-mer (décembre 2026), toutes en échec au cadastre de novembre 2025 à décembre 2026
- **Écarté parce que** : aucune analyse d'outre-mer n'aboutissait, donc les autres sources n'y ont jamais été éprouvées. Sur la parcelle testée (`97416000EL0140`, Saint-Pierre de La Réunion), ZAE et zones de contrainte Enedis sont en échec, transports et raccordement électrique reviennent vides : absence réelle ou référentiel sans l'outre-mer, rien ne le dit encore
- **Préalable** : après déploiement, relire `sources_echouees` et les champs vides des enrichissements d'outre-mer par source, puis traiter chaque source à part (périmètre du référentiel, projection, ou critère à laisser indisponible plutôt qu'à « non »)

### Territoires d'outre-mer absents du cadastre de l'IGN

- **Origine** : correctif du code INSEE des parcelles d'outre-mer (décembre 2026), relevé apicarto du 2026-12-09
- **Écarté parce que** : deux cas restent sans parcelle, quel que soit le format de l'identifiant, et la suite relève d'un arbitrage métier. Saint-Pierre-et-Miquelon (`975xx`) : l'IGN répond sans erreur mais ne renvoie aucune parcelle. Wallis-et-Futuna (`986xx`), Polynésie française (`987xx`) et Nouvelle-Calédonie (`988xx`) : l'IGN refuse le code (« Invalid INSEE code »), ces collectivités tiennent leur propre cadastre. Le format de ces identifiants est accepté, puis l'analyse échoue en parcelle introuvable (cf. « Erreur 500 quand aucune parcelle du site n'existe »)
- **Préalable** : décider si ces territoires entrent dans le périmètre de Mutafriches. Si oui, trouver une source parcellaire par territoire et vérifier que les autres sources d'enrichissement les couvrent ; sinon, l'annoncer dans l'interface et la documentation d'intégration plutôt que d'échouer sans explication

### Maquettes Figma « Locaux d'activité »

- **Origine** : #226
- **Écarté parce que** : hors code ; la carte de la page d'accueil a été retouchée en attendant
- **Préalable** : export Figma à jour

### Surface bâtie BDNB comptée deux fois sur les groupes à cheval sur plusieurs parcelles

- **Origine** : analyse des pannes BDNB d'octobre 2026
- **Écarté parce que** : défaut d'exactitude distinct de la disponibilité de l'API ; la vue `batiment_groupe_complet/parcelle` renvoie le groupe entier pour chaque parcelle qu'il touche (`l_parcelle_id` > 1), donc un site multi-parcelle additionne sa surface plusieurs fois (ex. groupe `bdnb-bg-MHVH-E6JW-Y93A`, 596 m², présent sur `490200000A0773` et `490200000A1088`)
- **Mesure du 2026-11-03** (table attributaire, prod) : 244 sites sur 3 004 ont une surface bâtie supérieure à leur surface, dont 130 de plus de 50 % (Ex-Schulmann à Montereau : 27 473 m² bâtis pour 8 466 m²). 73 de ces sites sont **mono-parcelles** : le groupe entier est aussi attribué à une parcelle qu'il ne fait que toucher. L'écart est désormais public, via `GET /api/attributaire/sites` et la question Metabase 245
- **Préalable** : mesurer l'écart sur les sites multi-parcelles enrichis, puis dédoublonner par `batiment_groupe_id` dans `enrichirMulti` (le détail par groupe est déjà conservé dans `cache_bdnb_parcelles.groupes`, aucun appel BDNB supplémentaire à prévoir ; le surplus change les indices : valider avec l'équipe métier, éventuellement via une version d'algorithme). Le cas mono-parcelle demande en plus de répartir l'emprise d'un groupe entre les parcelles qu'il touche, ou de plafonner à la surface du site : à arbitrer

### Clé API BDNB ou import local si les parcelles neuves dépassent le quota

- **Origine** : ADR-0052 (cache par parcelle et appels groupés)
- **Écarté parce que** : le cache de 30 jours et le groupement des appels ramènent la consommation à ~1 800 appels par mois pour les parcelles partenaires, mais ne protègent pas d'un afflux de parcelles neuves (premier passage = un appel pour ~10 groupes de bâtiments)
- **Préalable** : surveiller `x-quota-remaining` (`scalingo --region osc-secnum-fr1 --app mutafriches run "curl -si …"`) ; si le volume de parcelles neuves approche 10 000 appels dans la fenêtre, demander une clé API sur `api-portail.bdnb.io` ou évaluer un import local `raw_*`

### Régime de déclaration des installations classées (« Autres régimes »)

- **Origine** : ADR-0059
- **Écarté parce que** : GéoRisques range sous « Autres régimes » des fiches sans état d'activité, dont vraisemblablement les installations soumises à déclaration ; aucune documentation de l'API ne le confirme. Elles sont écartées des deux règles
- **Préalable** : confirmation du contenu d'« Autres régimes » auprès de GéoRisques, puis arbitrage produit : les garder pour la seule pré-sélection pollution remonterait la part de sites signalés (chiffre dans l'ADR-0059)

### Effet du retour du PPR sur `risqueInondation`

- **Origine** : ADR-0060
- **Écarté parce que** : le PPR ne contribuait plus au critère depuis août 2026 au moins (route GéoRisques retirée) ; il y revient, limité aux plans couvrant l'inondation, sans que la part de sites qui repassent à « oui » ait été mesurée
- **Préalable** : rejouer la règle sur un échantillon des parcelles analysées (méthode de l'ADR-0059) et comparer avec TRI, AZI et PAPI seuls

### Source GéoRisques en échec comptée « non » dans les risques naturels

- **Origine** : ADR-0060
- **Écarté parce que** : hors périmètre du correctif. `RisquesNaturelsEnrichissementService` lit un appel TRI, AZI, PAPI ou PPR en échec comme « pas d'exposition » et range la source dans `sourcesUtilisees` ; `risqueInondation` vaut alors « non » au lieu de rester indéterminé, et compte dans la fiabilité. Les mêmes routes sont aussi appelées une seconde fois par `GeoRisquesOrchestrator` pour les données brutes
- **Préalable** : décider de la valeur du critère quand une partie des quatre sources manque (sémantique `null` / `undefined`), puis mutualiser les appels entre les deux services

### Valeurs de zonage sans score dans la matrice

- **Origine** : peuplement de la table attributaire (ADR-0053)
- **Écarté parce que** : défaut de l'algorithme, antérieur à la table : l'enrichissement produit `zonagePatrimonial` = `monument-historique`, `spr`, `zppaup`, `avap` et `zonageEnvironnemental` = `parc-naturel-regional`, que `MATRICE_SCORING` ne score pas ; le critère est alors ignoré au calcul (sur la copie locale de la prod, environ 1 100 occurrences pour 1 680 sites)
- **Préalable** : décider avec l'équipe métier si ces valeurs se ramènent à une valeur scorée (`perimetre-abf`, `site-inscrit-classe`…) ou reçoivent un score, puis publier une version d'algorithme

### Rattrapage du zonage environnemental des sites déjà évalués

- **Origine** : ADR-0061
- **Écarté parce que** : Natura 2000 et les réserves naturelles n'ont jamais été détectées avant le correctif (routes API Carto inexistantes) ; les enrichissements, les évaluations et la table attributaire antérieurs portent `hors-zone` ou `parc-naturel-regional` à tort, et la part de sites concernés n'a pas été mesurée
- **Préalable** : rejouer la détection sur les parcelles déjà analysées (copie locale de la production, appels API Carto limités en débit) pour compter les sites qui changent de valeur et l'écart d'indice, puis décider d'un recalcul (table attributaire, évaluations partenaires) et d'une information aux intégrateurs

### Ordre de priorité et périmètre du zonage environnemental

- **Origine** : ADR-0061
- **Écarté parce que** : arbitrage métier, hors correctif. Le calculateur classe Natura 2000, puis ZNIEFF, puis parc, puis réserve, alors que la réserve est la valeur la plus contraignante de la matrice : sur les 170 emprises de la route `rnn`, 4 sortent `reserve-naturelle`, les autres `natura-2000` (145), `znieff-type-1-2` (19) ou `parc-naturel-regional` (2, non scoré). Les 17 périmètres de protection comptent comme réserve (centre de Digne-les-Bains compris). Les parcs nationaux (`/nature/pn`) et les réserves de chasse et de faune sauvage (`/nature/rncf`) ne sont pas interrogés, les réserves régionales ne sont servies par aucune route
- **Préalable** : décision de l'équipe métier sur l'ordre (la plus contraignante d'abord ?), sur les périmètres de protection et sur les protections à ajouter ; `parc-naturel-national` demande un score dans la matrice (cf. « Valeurs de zonage sans score dans la matrice »), donc une version d'algorithme

### `siteEnCentreVille` à `false` quand la mairie est introuvable

- **Origine** : correctif de la recherche de mairie (annuaire Service Public, décembre 2026)
- **Écarté parce que** : `TransportEnrichissementService` pose `false` en cas d'échec, donc le
  site est noté « hors centre-ville » et le critère compte dans la fiabilité alors que la donnée
  manque ; passer à `undefined` change des indices et demande de vérifier l'affichage
- **Préalable** : arbitrage métier sur la valeur d'un critère indisponible, et contrôle des
  écrans qui lisent `siteEnCentreVille`

### Évaluations calculées sans mairie dans les grandes communes

- **Origine** : même correctif ; l'adapter ne lisait que 20 fiches par commune, et la mairie
  d'environ 130 communes de plus de 20 fiches (Angers, Épinal, Besançon, Reims, Metz, Nancy…)
  n'y figurait pas
- **Écarté parce que** : 9 % des enrichissements hors cache et hors pré-chauffe sur 90 jours
  portent un « hors centre-ville » par défaut, repris par leurs évaluations ; le rattrapage est
  à mesurer avant de recalculer quoi que ce soit
- **Préalable** : compter en production les évaluations et les lignes de la table attributaire
  issues d'un enrichissement dont `sources_echouees` contient « API Service Public »

## Table attributaire

### Échelles EPCI et département

- **Origine** : ADR-0053 (route par code commune)
- **Écarté parce que** : la commune suffit au premier besoin (Montereau-Fault-Yonne)
- **Préalable** : un besoin exprimé ; `communes.epci_siren` et `communes.departement` permettent d'ajouter `?epci=` ou `?departement=` sans changer la table

### Export CSV ou CNIG par commune

- **Origine** : ADR-0053
- **Écarté parce que** : JSON et GeoJSON couvrent l'usage SIG ; le CSV CNIG existe déjà par partenaire (ADR-0042)
- **Préalable** : demande d'une collectivité ; réutiliser `construireFricheCnig` et `versCsv` (`apps/api/src/partenaires/export/`)

### Sites partenaires sans enrichissement en base

- **Origine** : premier peuplement de la table attributaire (62 sites sur 1 680 en local)
- **Écarté parce que** : le script n'appelle aucune API externe, pour ménager le quota BDNB
- **Préalable** : vérifier en production combien restent après une semaine de pré-chauffe ; au besoin, un mode `--enrichir-manquants` borné en nombre d'appels

### Sites qui se recoupent

- **Origine** : ADR-0053 (correspondance exacte des ensembles de parcelles)
- **Écarté parce que** : rattacher un ensemble proche à un site partenaire demande une règle métier (part de surface commune, parcelle prédominante identique)
- **Préalable** : mesurer les recoupements par commune, puis décider de la règle avec l'équipe

### Distance de raccordement électrique de 999 000 m dans d'anciens enrichissements

- **Origine** : question Metabase 245 « Table attributaire — critères des sites » (2026-11-03)
- **Écarté parce que** : sans effet sur les indices, seul l'affichage est faux. Ancienne valeur sentinelle de l'adapter Enedis, supprimée par #182 (11/09/2026) : 999 km et `null` tombent dans la même tranche « au-delà de 5 km » (`raccordement-electrique-scoring.spec.ts`). Elle n'est plus produite (dernière occurrence en octobre 2026), mais 118 sites sur 3 004 la portent encore, parce que leur enrichissement retenu date de janvier à septembre 2026, souvent l'instantané de leur évaluation. La route publique et Metabase affichent donc 999 000 m.
- **Préalable** : choisir entre ramener une distance de 999 000 m à `null` dans `criteresAutomatiques` (`apps/api/src/attributaire/attributaire.builder.ts`) puis relancer `pnpm attributaire:peupler`, ou attendre que ces sites soient réenrichis. Les autres distances ne portent pas de sentinelle (aucune au-delà de 100 km au 2026-11-03)

### Renseigner `partenaire_sites.code_insee`

- **Origine** : ADR-0053 (vide pour les 415 sites des 4 partenaires)
- **Écarté parce que** : la table attributaire lit le code INSEE de l'enrichissement ; seul le filtre `--commune` du script s'en passe en lisant le préfixe des parcelles
- **Préalable** : migration de données depuis le préfixe des parcelles, ou depuis la commune prédominante du cache d'enrichissement

## Extension QGIS

> Contexte : l'extension (dépôt `mutafriches-qgis`) appelle l'API existante sans changement de
> code, site par site (`POST /enrichissement` puis `POST /evaluation/calculer`), avec une origine
> partagée reprise dans la table `integrateurs` (« QGIS non déclaré », ADR-0055). Plan complet :
> `mutafriches-qgis/docs/plan-implementation-reelle.md`.

### Brancher l'extension QGIS sur la déclaration par structure

- **Origine** : ADR-0055 ; l'API accepte la déclaration et lit l'en-tête client, l'extension ne
  les utilise pas encore
- **Écarté parce que** : dépôt `mutafriches-qgis`, release séparée ; les versions actuelles
  continuent de fonctionner sous l'origine partagée
- **Préalable** : dans l'extension, l'accueil appelle `POST /api/integrateurs/declarations`
  (canal `qgis` : structure, type, prénom, nom, e-mail, domaine), mémorise l'origine renvoyée,
  l'envoie dans
  `Origin` avec `X-Mutafriches-Client: qgis/<version>` ; retirer ensuite l'origine partagée

### Identification facultative dans l'extension QGIS

- **Origine** : simplification des textes du tutoriel `/utiliser-mutafriches/extension-qgis` (2026-11-18)
- **Écarté parce que** : le tutoriel annonce l'identification comme facultative, alors que
  l'extension exige encore une structure et une adresse mail valide pour passer l'accueil
  (`Utilisateur.complet`, `mutafriches/ui/accueil.py`) ; seul le consentement y est facultatif
- **Préalable** : réécrire la phrase du tutoriel quand l'extension sera branchée sur la
  déclaration par structure : l'ADR-0055 rend la structure, le domaine, le prénom, le nom et
  l'adresse e-mail obligatoires

### Suivi de consultation du tutoriel QGIS

- **Origine** : tutoriel `/utiliser-mutafriches/extension-qgis`
- **Écarté parce que** : un nouvel événement demande une migration de `type_evenement_enum`,
  à grouper avec celle des événements de l'extension pour éviter deux migrations concurrentes
- **Préalable** : sujet « Événements de l'extension QGIS »

### Événements de l'extension QGIS

- **Origine** : plan d'implémentation QGIS, chantier M2
- **Écarté parce que** : `POST /evenements` n'accepte que les origines Mutafriches et ignore
  `integrateur` dans le corps ; seuls les enrichissements et les évaluations sont mesurés
- **Préalable** : extension branchée sur la déclaration par structure (sujet ci-dessus), puis
  ouverture de `POST /evenements` aux origines du registre, nouveaux `TypeEvenement` et
  migration de l'enum

### Import d'inventaire CNIG et traitement par lot

- **Origine** : plan d'implémentation QGIS, chantier M3
- **Écarté parce que** : l'extension contrôle le fichier CNIG elle-même et enchaîne les appels
  site par site, ce qui suffit sous 100 requêtes par minute pour quelques dizaines de sites
- **Préalable** : mesurer les volumes réels (précédent EPFGE : 1 300 sites) ; au-delà d'une
  cinquantaine de sites par inventaire, route d'import, suivi d'avancement et file de tâches

### Erreur 500 quand aucune parcelle du site n'existe

- **Origine** : test de l'extension QGIS avec son fichier exemple (2026-11-11)
- **Écarté parce que** : `POST /enrichissement` répond `500 Erreur lors de l'enrichissement`
  pour un site dont aucune parcelle n'est au cadastre (ex. `99999000ZZ0010`), en production comme
  en staging ; l'extension traduit ce 500 en message clair, mais un client ne peut pas le
  distinguer d'une vraie panne
- **Préalable** : répondre 404 ou 422 avec les parcelles introuvables (ADR-0044 les écarte déjà
  sans erreur quand il en reste au moins une)

### Contrôles de cohérence d'un site côté API

- **Origine** : analyse du dépôt pour l'extension QGIS
- **Écarté parce que** : contiguïté, surface d'un seul tenant et commune unique ne sont
  vérifiées que dans l'interface web ; l'API accepte un ensemble de parcelles disjointes
- **Préalable** : règle métier commune au web, à l'API et à l'extension (tolérance, statut
  bloquant ou « à vérifier »)

### Synthèse territoriale calculée par l'API

- **Origine** : plan d'implémentation QGIS, chantier M4
- **Écarté parce que** : l'extension agrège elle-même (usages prioritaires, niveaux de
  fiabilité, profils d'écart, forte compatibilité) ; les seuils d'affichage y sont recopiés
- **Préalable** : valider la grille des profils de sites et le seuil de forte compatibilité,
  puis les exposer une fois côté API

### Inventaires envoyés par l'extension et table attributaire publique

- **Origine** : analyse du dépôt pour l'extension QGIS
- **Écarté parce que** : tout site évalué entre dans `attributaire_sites` et devient lisible par
  `GET /api/attributaire/sites` ; aucun inventaire n'est privé à son émetteur
- **Préalable** : arbitrage produit (public par défaut ou non), à rapprocher du sujet « Sites
  qui se recoupent »

### Partenaire par structure pilote plutôt qu'un partenaire « qgis »

- **Origine** : question posée lors du passage au réel de l'extension
- **Écarté parce que** : un partenaire unique mélangerait les sites de tous les utilisateurs
  sur une page publique ; la création passe par le seed et l'ajout est limité à 20 parcelles
- **Préalable** : pour deux ou trois collectivités testeuses, créer leur partenaire comme pour
  le SCET (pré-chauffe nocturne et export CNIG) ; `?partenaire=` n'est lu que depuis le site

### Quota BDNB et inventaires de masse

- **Origine** : analyse du dépôt pour l'extension QGIS
- **Écarté parce que** : un inventaire de plusieurs centaines de sites neufs entame le quota
  d'environ 10 000 appels par mois
- **Préalable** : sujet « Clé API BDNB ou import local si les parcelles neuves dépassent le quota »

## Registre des intégrateurs

### Cartes Metabase sur le registre

- **Origine** : ADR-0055
- **Écarté parce que** : toute modification de Metabase attend un accord explicite
- **Préalable** : remplacer les `CASE` en dur par `LEFT JOIN integrateurs i ON i.cle_stats =
  integrateur`, ajouter « déclarés et actifs par canal » et une alerte sur
  `statut = 'en_attente'` ; le canal QGIS couvre `qgis.mutafriches.beta.gouv.fr` (anciennes
  versions, auparavant comptées avec le site) et `qgis:%`

### Conservation et vérification des contacts dans Brevo

- **Origine** : ADR-0055 (adresse e-mail obligatoire, conservée chez Brevo uniquement)
- **Écarté parce que** : réglages du compte Brevo, hors dépôt
- **Préalable** : durée de conservation alignée sur la politique de confidentialité (36 mois),
  contrat de sous-traitance confirmé avec le DPO de l'ADEME ; double confirmation de l'adresse
  si les fausses saisies se multiplient

### Registre iframe servi par la table

- **Origine** : ADR-0055 (l'iframe garde `INTEGRATEURS_IFRAME` pour liste d'autorisation)
- **Écarté parce que** : un intégrateur iframe demande encore un déploiement ; le rendre
  dynamique impose un `IframeProvider` asynchrone sur le chemin de Bénéfriches en production
- **Préalable** : plus de deux ou trois demandes d'iframe par an

## Contrat API et dépréciations

### Retrait des champs et alias dépréciés

- **Origine** : ADR-0033, DTO d'enrichissement, enums d'événements
- **Écarté parce que** : délai d'une version laissé aux intégrateurs
- **Préalable** : vérifier qu'aucun intégrateur ne les lit, puis retirer :
  - `risquesGeorisques` (encore lu par `DiagnosticRisquesSection` et `SiteDetail.tsx`) ;
  - `trameVerteEtBleue` dans `enums.enrichi` et `raccordementEau` dans `enums.saisie` (`metadata.enums.ts`) ;
  - l'alias `ContexteEvenement.STEP1_TOGGLE` ;
  - `DONNEES_COMPLEMENTAIRES_SAISIES` et `EVALUATION_TERMINEE`, que l'UI émet encore.

## Sécurité

### Alertes CodeQL ouvertes

- **Origine** : onglet Security du dépôt
- **Écarté parce que** : jamais triées ; #30, #26, #24 et #15 corrigées par la PR de durcissement (ADR-0051)
- **Préalable** : trier les deux restantes (corriger ou rejeter avec justification) :
  - #36 `js/http-to-file-access`, `reconcilier-cadastre-partenaire.ts` (introduite par #208) : script
    local qui écrit un fichier de rapport à partir d'une réponse apicarto, à rejeter avec justification
    ou à borner (chemin fixe, contenu JSON sérialisé) ;
  - #31 `actions/unpinned-tag`, `partenaires-prefetch.yml` : épingler les actions sur un SHA, dans
    les quatre workflows pour rester cohérent.

### Content-Security-Policy

- **Origine** : la CSP posée par `helmet` se limite à `frame-ancestors` (ADR-0051)
- **Écarté parce que** : l'UI charge des tiers (DSFR, tuiles IGN, Metabase, calendrier de rendez-vous, apicarto, Matomo
  `stats.beta.gouv.fr` en `script-src` et `connect-src`) : les
  autres directives écrites à l'aveugle cassent la carte ou les statistiques
- **Préalable** : relever les origines chargées en production (onglet réseau sur `/analyser`,
  `/statistiques`, `/iframe`), passer d'abord par `Content-Security-Policy-Report-Only`

### `ValidationPipe` sans `whitelist`

- **Origine** : `main.ts` (`new ValidationPipe()` sans option)
- **Écarté parce que** : `CalculerMutabiliteSwaggerDto` ne porte aucun décorateur `class-validator` ;
  `whitelist: true` viderait le corps du calcul
- **Préalable** : décorer les DTO d'entrée (`donneesEnrichies`, `donneesComplementaires`), puis activer
  `whitelist` et `forbidNonWhitelisted`

### Certificat PostgreSQL non vérifié

- **Origine** : `app.config.ts` (`ssl: { rejectUnauthorized: false }` sur l'URL Scalingo)
- **Écarté parce que** : Scalingo fournit un certificat auto-signé sur le réseau interne
- **Préalable** : vérifier si l'addon expose une CA (`SCALINGO_POSTGRESQL_URL` + `sslrootcert`) et
  épingler le certificat

### Opposition à la mesure d'audience

- **Origine** : ADR-0057 (durées de 13 et 25 mois alignées sur la CNIL)
- **Écarté parce que** : la purge couvre les durées, pas les autres conditions de l'exemption
  de consentement ; effacer les données de site ne fait que créer un nouvel identifiant
- **Préalable** : confirmer avec le DPO de l'ADEME si un mécanisme d'opposition est requis ; le
  cas échéant, un lien dans la politique de confidentialité qui pose un marqueur en
  `localStorage` et coupe `visitorId` des événements et des évaluations

## Type de propriétaire présumé

### Valeur par défaut côté serveur pour les intégrateurs

- **Origine** : ADR-0063
- **Écarté parce que** : appliquer `typeProprietairePresume` quand un intégrateur envoie `ne-sait-pas` reviendrait à noter une donnée non confirmée
- **Préalable** : mesurer sur `evaluations` le taux de correction de la présélection par les utilisateurs du site

### Propriétaire supposé dans l'export CNIG

- **Origine** : ADR-0063
- **Écarté parce que** : le standard distingue le propriétaire connu du propriétaire supposé, à l'image de la pollution supposée (ADR-0056) ; l'attribut reste à choisir
- **Préalable** : arbitrage sur l'attribut CNIG, puis mise à jour de `docs/export-cnig.md`

### Rappel annuel du millésime DGFiP

- **Origine** : ADR-0063
- **Écarté parce que** : la régénération du fichier dépend d'un téléchargement manuel, sans rappel automatique
- **Préalable** : reprendre le workflow d'issue mensuelle des zones de contrainte EnR (ADR-0046), en annuel, à la publication de novembre

### Fichiers fonciers du Cerema

- **Origine** : veille du 2026-12-10 sur les sources de propriété
- **Écarté parce que** : accès restreint aux ayants droit, et réexposition publique d'une donnée dérivée non tranchée ; ils couvriraient pourtant les particuliers
- **Préalable** : réponse du Cerema (datafoncier@cerema.fr) sur l'éligibilité et la diffusion d'un type de propriétaire agrégé

---

## Ménage

### Code mort dans l'UI

- **Origine** : relevé du 2026-10-06
- **Écarté parce que** : sans impact fonctionnel
- **Préalable** : aucun ; retirer `ROUTES.DEBUG`, `getStepRoute` et `enrichirParcelle` (marqués `@deprecated`, plus aucun appelant)

### Documentation périmée

- **Origine** : relevé du 2026-10-06
- **Écarté parce que** : sans impact fonctionnel
- **Préalable** : aucun ; corriger :
  - les routes `/friches/*` « DEPRECATED » du `README.md`, alors qu'aucun module `friches` n'existe ;
  - l'ADR-0021 noté « à venir » dans `docs/ajout-partenaire.md` ;
  - les numéros d'ADR en double (0015, 0021, 0028, 0037), à renuméroter en mettant à jour les liens.
