# ADR-0061 : Zonage environnemental, routes API Carto Nature réelles et échec distinct de l'absence

**Date** : 2026-12-09
**Statut** : Accepté

## Contexte

Trois avertissements revenaient à chaque enrichissement : `Request failed with status code 404` sur `/nature/natura2000-directive-habitats`, `/nature/natura2000-directive-oiseaux` et `/nature/reserves-naturelles`. Le critère `zonageEnvironnemental` (poids 1) en dépend.

Relevé du 9 décembre 2026 sur `https://apicarto.ign.fr/api`, en `POST` avec `{"geom": {"type": "Point", "coordinates": [4.55, 43.5]}}` (Camargue) :

| Route | Réponse |
|-------|---------|
| `/nature/natura2000-directive-habitats`, `/nature/natura2000-directive-oiseaux`, `/nature/reserves-naturelles` | 404, page Express `Cannot POST /api/nature/…` |
| `/nature/natura-habitat`, `/nature/natura-oiseaux` | 200, une zone « Camargue » chacune |
| `/nature/rnn` | 200, réserve « Camargue » |
| `/nature/znieff1`, `/nature/znieff2`, `/nature/pnr` | 200, une zone chacune |
| `/nature/rnc`, `/nature/rncf`, `/nature/pn` | 200, collection vide |

**Ces trois routes n'ont jamais existé.** Le contrôleur du module (`controllers/nature/index.js`, dépôt public `IGNF/apicarto`) porte `natura-habitat`, `natura-oiseaux` et `rnc` depuis sa création en juin 2020, `rnn`, `pnr` et `rncf` depuis 2021 ; aucune version ne contient les chemins que nous appelions. L'adapter les interroge depuis son premier commit (novembre 2025) : Natura 2000 et les réserves naturelles n'ont donc **jamais** été détectées. La production le confirme : sur 26 108 enrichissements enregistrés jusqu'au 9 décembre 2026, 16 865 portent `hors-zone`, 4 665 `znieff-type-1-2`, 2 361 `parc-naturel-regional`, 2 217 aucune valeur ; aucun `natura-2000`, aucun `reserve-naturelle`.

L'erreur est restée muette pour trois raisons :

- le service lisait un appel en échec comme zéro zone (`habitats.success && habitats.data ? … : 0`) et journalisait « Natura 2000: aucune » ;
- `ApiCartoNature` restait dans `sourcesUtilisees`, jamais dans `sourcesEchouees`, parce que les routes ZNIEFF et PNR répondaient ;
- le monitoring ne sondait que `/nature/znieff1`.

Périmètre des routes, d'après la spec (`https://apicarto.ign.fr/api/doc/nature.yml`, module 2.10.6) :

| Route | Contenu |
|-------|---------|
| `natura-habitat`, `natura-oiseaux` | Natura 2000, directives Habitats (SIC) et Oiseaux (ZPS) |
| `znieff1`, `znieff2` | ZNIEFF |
| `pnr` | parcs naturels régionaux |
| `rnn` | « réserves naturelles hors Corse » : 153 réserves nationales et 17 périmètres de protection |
| `rnc` | réserves naturelles de Corse |
| `rncf` | réserves nationales de chasse et de faune sauvage |
| `pn` | parcs nationaux |

Les réserves naturelles régionales ne sont servies par aucune route.

## Décision

> L'adapter interroge les routes réelles du module Nature. Une route en échec rend sa détection indéterminée, jamais absente : le zonage n'est rendu que si le classement ne dépend d'aucune détection en échec, sinon il reste `undefined` et la source passe dans `sourcesEchouees`.

- **Routes** : `natura-habitat`, `natura-oiseaux`, `znieff1`, `znieff2`, `pnr`, `rnn` et `rnc`, déclarées dans `ROUTES_API_CARTO_NATURE` (`api-carto-nature.constants.ts`). `rnc` est le pendant corse de `rnn` : sans elle, une réserve de Corse resterait invisible, alors que la valeur `reserve-naturelle` ne distingue pas les territoires.
- **`rncf` et `pn` ne sont pas interrogées.** Une réserve de chasse n'est pas une réserve naturelle au sens de la matrice ; un parc national produirait `parc-naturel-national`, valeur que `MATRICE_SCORING` ne score pas. Les deux élargiraient le critère : arbitrage métier, tracé dans `docs/SUJETS-A-TRAITER.md`.
- **Détection** : une zone trouvée par une route suffit à conclure à la présence ; l'absence exige que toutes les routes de la détection aient répondu. Sinon la détection vaut `null` (`EvaluationZonageEnvironnemental`).
- **Classement** : l'ordre du calculateur est inchangé (Natura 2000, ZNIEFF, parc, réserve). Il s'arrête sur la première détection indéterminée et rend `undefined` ; une zone de rang supérieur déjà trouvée conclut malgré un échec plus bas.
- **Sources** : `ApiCartoNature` figure dans `sourcesEchouees` dès qu'une route échoue, même si le zonage a pu être rendu, et `zonageEnvironnemental` dans `champsManquants` quand il est indéterminé. Le statut passe à `PARTIEL` : le résultat n'est pas servi depuis le cache, l'appel suivant réessaie.
- **Adapter** : une réponse 200 qui n'est pas une collection de zones est un échec. Un 404 est journalisé en erreur : hors zone, ces routes répondent 200 avec une collection vide, un 404 ne peut venir que d'une route retirée.
- **Monitoring** : une sonde par route, générée depuis `ROUTES_API_CARTO_NATURE` ; une route ajoutée à l'adapter est sondée sans autre geste.

**Pas de nouvelle version d'algorithme** : ni la matrice, ni les poids, ni l'ordre de classement ne changent, seule la donnée d'entrée d'un critère est rétablie (précédents : ADR-0047, ADR-0059).

## Options envisagées

### Option A — routes réelles, détection indéterminée par route (retenue)

- Avantages : un échec ne produit plus de faux « hors zone » ; le critère reste rendu quand l'échec ne peut pas changer le classement ; la panne se voit dans `sourcesEchouees` et au monitoring.
- Inconvénients : `ApiCartoNature` peut figurer à la fois dans les sources utilisées et échouées ; sept appels par enrichissement au lieu de six.

### Option B — corriger les trois chemins seulement

- Avantages : correctif d'une ligne par route.
- Inconvénients : la prochaine route retirée ou en panne redonnerait un faux « hors zone » sans alerte, soit le défaut qui a tenu treize mois.

### Option C — tout échec rend le zonage indéterminé

- Avantages : règle la plus simple à expliquer.
- Inconvénients : perd un zonage certain (site en Natura 2000, route des réserves en panne) alors que l'ordre de priorité le garantit.

### Option D — ajouter `pn` et `rncf` dans le même correctif

- Avantages : couverture complète des protections servies par l'API.
- Inconvénients : change ce que mesure le critère sans arbitrage métier, et `parc-naturel-national` n'a pas de score.

## Conséquences

### Positives

- Natura 2000 et les réserves naturelles sont détectées pour la première fois. Sites de contrôle : `41106000AK0352` (Lamotte-Beuvron, Sologne) passe de `hors-zone` à `natura-2000` ; `57323000230066` (Hettange-Grande) de `hors-zone` à `reserve-naturelle` ; `13004000PR1573` (Salin-de-Giraud) de `parc-naturel-regional`, non scoré, à `natura-2000`.
- Une route retirée fait passer `ApiCartoNature` dans `sourcesEchouees` et sa sonde en panne.

### Négatives / Risques

- **Les indices changent pour les sites en Natura 2000 ou en réserve** : le critère passe de « + » à « − » ou « −− » sur six usages, et de neutre à « + » ou « ++ » pour la renaturation. Les évaluations déjà enregistrées gardent leurs indices ; la part de sites concernés n'a pas été mesurée.
- **`reserve-naturelle` reste rare.** L'ordre du calculateur fait passer Natura 2000, les ZNIEFF et les parcs avant les réserves : sur les 170 emprises de `rnn`, 145 sont aussi en Natura 2000, 19 en ZNIEFF, 2 en parc régional, 4 seulement sortent `reserve-naturelle`. `docs/enrichissement.md` annonçait l'ordre inverse (réserve en tête) ; la documentation est alignée sur le code, l'arbitrage est tracé.
- **Les périmètres de protection comptent comme réserve** : celui de la réserve géologique de Haute-Provence couvre le centre de Digne-les-Bains (`04070000AK0001`, 1 boulevard Gassendi, sort `reserve-naturelle`).
- Les sondes ne voient un 404 qu'avec le classement des 4xx en panne, apporté par la PR #302 (ADR-0060).

### Migration

Aucune migration de données. Les enrichissements en cache gardent l'ancienne valeur 24 h au plus ; la pré-chauffe quotidienne rafraîchit les sites partenaires. Le rattrapage des évaluations passées et de la table attributaire est tracé dans `docs/SUJETS-A-TRAITER.md`.

## Liens

- Adapter : `apps/api/src/enrichissement/adapters/api-carto/nature/`
- Service et calculateur : `apps/api/src/enrichissement/services/zonage/zonage-environnemental/`
- Monitoring : `apps/api/src/donnees-externes/api-monitoring.config.ts`
- Spec du module : `https://apicarto.ign.fr/api/doc/nature.yml`
- Contrôleur amont : dépôt `https://github.com/IGNF/apicarto`, fichier `controllers/nature/index.js`
- Précédent : ADR-0060 (routes PPR GéoRisques retirées, PR #302)
