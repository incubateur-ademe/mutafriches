# ADR-0060 : PPR GéoRisques par famille, seuls les plans couvrant l'inondation comptent

**Date** : 2026-12-08
**Statut** : Accepté

## Contexte

Deux sources GéoRisques figuraient dans `sourcesEchouees` de chaque enrichissement : `GeoRisques-OLD` et `GeoRisques-PPR`. La seconde alimente `risqueInondation` (poids 1), « oui » si TRI, AZI, PAPI ou PPR signale une exposition.

Relevé du 8 décembre 2026 sur `https://www.georisques.gouv.fr/api/v1`, pour Montereau-Fault-Yonne (2.9641, 48.3853) :

| Requête | Réponse |
|---------|---------|
| `GET /ppr?latlon=2.9641,48.3853&rayon=1000` | 404, `"message": "No endpoint GET /api/v1/ppr."` |
| `GET /gaspar/pprn?longitude=2.9641&latitude=48.3853` | 200, un plan `PPRN-I` (PPRI Seine), zone « Prescriptions » |
| `GET /gaspar/pprt` et `/gaspar/pprm`, mêmes paramètres | 200, aucun plan |
| `GET /old?latlon=2.9641,48.3853` | 404, `"message": "Pas de résultat trouvé"` |
| `GET /old?latlon=4.254,43.8` (Langlade, Gard) | 200, une obligation |

Deux causes distinctes :

- **PPR** : la route unique `/ppr` a été retirée. La spec OpenAPI (`/api/v3/api-docs`) ne la décrit plus et propose une route par famille de plan : `/gaspar/pprn` (naturels), `/gaspar/pprt` (technologiques), `/gaspar/pprm` (miniers), publiques en v1, sans jeton. Une fixture de test du 28 août 2026 porte déjà `GeoRisques-PPR` en échec : le PPR ne contribue plus à `risqueInondation` depuis cette date au moins.
- **OLD** : la route existe, mais répond **404 quand le point n'est soumis à aucune obligation** (Paris, Montereau), seule route GéoRisques à le faire parmi celles que nous appelons. L'adapter prenait ce 404 pour une panne.

Le monitoring classait ces deux 404 en `up` (« le serveur répond »), ce qui a masqué la panne.

Les nouvelles routes changent ce qui est mesuré :

- **plus de rayon** : la recherche se fait par point (`longitude`, `latitude`) ou par commune (`codeInsee`). Par point, GéoRisques renvoie les plans qui couvrent le point et, quand le zonage est numérisé, la seule zone réglementaire où il se trouve. À Montereau, le centre est en zone « Prescriptions », le plateau de Surville (même commune) n'est dans aucun plan ;
- **plus d'état ni de type de risque** dans la liste (prescrit, approuvé, code de risque) : seul `modeleProcedure` distingue les plans (`PPRN-I`, `PPRN-Multi`, `PPRN-RGA`, `PPRN-Mvt`, `PPRN-IF`, `PPRN-L`, `PPRN-S`, `PPRN-Av`, `PPRN-Cy`, `PPRT`, `PPRM`). Le détail par aléa demande un appel par plan (`/gaspar/pprn/{idGaspar}`, 2 s).

L'ancienne règle comptait **tout PPR** à 1 km, quel que soit son risque : un plan technologique ou de mouvement de terrain classait le site en risque d'inondation. La documentation publique (`SOURCES_DONNEES`) annonçait pourtant « PPR inondation ».

## Décision

> L'adapter interroge les trois routes par point et restitue tous les plans. Seuls les plans naturels de modèle `PPRN-I`, `PPRN-L` ou `PPRN-Multi` comptent pour `risqueInondation`. Un 404 « Pas de résultat trouvé » de `/old` vaut absence d'obligation.

- `PprService.getPpr` appelle les familles demandées en parallèle ; une famille en échec fait échouer la source entière, pour qu'un résultat partiel ne passe pas pour « aucun plan ».
- `risquesGeorisques.ppr` porte `exposition` (au moins un plan couvre le point) et `expositionInondation`. Le critère lit le second, et n'interroge que `/gaspar/pprn`.
- Les modèles retenus sont dans `PPR_MODELES_INONDATION` (`ppr.types.ts`). Vérification sur le détail des plans : 24 `PPRN-Multi` sur 24 et 5 `PPRN-L` sur 5, tirés au hasard, portent l'aléa GASPAR 11 « Inondation ».
- `OldService` accepte le 404 dont le corps porte `response_code: 404` ; un 404 sans cette enveloppe (route retirée) reste une panne.
- Le monitoring classe tout 4xx en `down`. Aucune autre sonde ne répondait en 4xx ; celle d'OLD vise désormais un point soumis à obligation, celle de PPR la route `/gaspar/pprn`.

**Pas de nouvelle version d'algorithme** : ni la matrice, ni les poids, ni les seuils ne changent, seule la donnée d'entrée d'un critère est rétablie (précédents : ADR-0047, ADR-0059).

## Options envisagées

### Option A — par point, plans couvrant l'inondation (retenue)

- Avantages : le critère dit ce que son nom annonce ; la zone réglementaire du site est restituée ; un seul appel pour le critère.
- Inconvénients : `PPRN-Multi` est retenu sur la foi d'un échantillon, pas d'une règle de GéoRisques ; un modèle nouveau est écarté sans bruit.

### Option B — par point, tout plan (règle d'origine)

- Avantages : aucune règle à maintenir.
- Inconvénients : un PPR technologique, minier, incendie ou argiles classe le site en risque d'inondation.

### Option C — par commune (`codeInsee`)

- Avantages : plus proche de l'ancien rayon de 1 km ; ne dépend pas du zonage numérisé.
- Inconvénients : toute la commune est exposée dès qu'un plan la touche (Montereau entier, plateau compris) ; demande le code INSEE, que l'orchestrateur GéoRisques ne reçoit pas.

### Option D — retirer la source

- Avantages : plus de dépendance à une route qui a déjà changé une fois.
- Inconvénients : le PPR est le seul des quatre référentiels à dire dans quelle zone réglementaire se trouve le site.

## Conséquences

### Positives

- Les deux sources ne sont plus en échec : 13 services GéoRisques sur 13 répondent à Montereau, contre 11.
- Une route retirée ou un quota épuisé apparaît `down` au monitoring, avec un avertissement dans le workflow quotidien.

### Négatives / Risques

- `risqueInondation` repasse à « oui » pour les sites couverts par un PPR inondation sans TRI, AZI ni PAPI à 1 km. **L'effet n'a pas été mesuré** sur les sites analysés (cf. `docs/SUJETS-A-TRAITER.md`). Les indices de ces sites changent sans changement de version d'algorithme.
- La recherche part du **centroïde** : un site à cheval sur une zone réglementaire peut être manqué.
- **Rupture du format** de `risquesGeorisques.ppr` restitué aux intégrateurs : `pprActifs`, `pprPrescrits`, `pprAbroges`, `communesConcernees`, `typesRisquesUniques` et, par plan, `etat`, `codeEtat`, `typeRisque`, `codeRisque`, `classesAlea`, `commune`, `dateApprobation`, `dateFinValidite` disparaissent, GéoRisques ne les fournissant plus dans la liste. Le champ était en échec, donc absent, depuis août 2026 au moins.
- La source PPR coûte quatre appels par enrichissement (trois pour les données brutes, un pour le critère) au lieu de deux.

### Migration

Aucune. Les enrichissements en cache (24 h) gardent l'ancien résultat jusqu'à expiration.

## Liens

- Spec OpenAPI : `https://www.georisques.gouv.fr/api/v3/api-docs`
- Adapters : `apps/api/src/enrichissement/adapters/georisques/ppr/`, `apps/api/src/enrichissement/adapters/georisques/old/`
- Critère : `apps/api/src/enrichissement/services/risques-naturels/risques-naturels-enrichissement.service.ts`
- Monitoring : `apps/api/src/donnees-externes/api-monitoring.service.ts`, `api-monitoring.config.ts`
