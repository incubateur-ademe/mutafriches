# ADR-0059 : Règle ICPE par régime et état d'activité, un rayon par usage

**Date** : 2026-12-03
**Statut** : Accepté

## Contexte

Deux booléens lisent les installations classées (ICPE) de GéoRisques autour du centroïde du site :

- `presenceRisquesTechnologiques`, critère noté (poids 1) : SIS à moins de 1 km ou ICPE à 500 m au plus ;
- `siteReferencePollue`, non noté : il propose « Oui » d'office à la question « Présence de pollution » et vaut « pollution supposée » dans l'export CNIG (ADEME, SIS, ICPE à 500 m, CASIAS à 100 m, cf. ADR-0056).

La règle comptait **toute fiche** renvoyée par `GET /api/v1/installations_classees`, quel que soit son régime. Or l'API range sous ce nom des fiches qui ne sont pas des installations classées au sens où on l'entend. Champs lus, tels que l'API les renvoie (aucune liste fermée dans la spec) :

| Champ | Valeurs rencontrées |
|-------|---------------------|
| `regime` | « Autorisation », « Enregistrement », « Autres régimes », « Non ICPE » |
| `etatActivite` | « En exploitation avec titre », « En exploitation sans titre », « En fin d'exploitation », `null` |
| `statutSeveso` | « Seveso seuil haut », « Seveso seuil bas », « Non Seveso », `null` |

Les fiches « Autres régimes » et « Non ICPE » n'ont jamais d'état d'activité. Une déchetterie « Non ICPE » à 452 m suffisait à classer un site en risque technologique (Neuvy-Saint-Sépulchre, `36141000AP0267`).

Mesure du 3 décembre 2026, rejouée avec le code de l'API sur 400 parcelles tirées au hasard parmi les 1 600 réellement analysées (même population que l'ADR-0056, aucun appel en échec). Part des parcelles ayant au moins une fiche à 500 m au plus :

| Régime et état | Parcelles |
|----------------|-----------|
| Toute fiche | 62 % |
| « Autres régimes » (sans état) | 36 % |
| « Non ICPE » (sans état) | 27 % |
| Autorisation ou enregistrement, en exploitation | 28 % |
| Autorisation ou enregistrement, en fin d'exploitation | 23 % |
| Autorisation ou enregistrement, état non renseigné | 1 % |

Deux défauts de l'adapter s'ajoutaient :

- la lecture se limitait à une page de 100 fiches alors que l'API **ne trie pas par distance** : au-delà, la fiche la plus proche pouvait manquer (137 fiches à 1 km à Marseille, `13205821D0023` ; 103 à Gennevilliers, `92036000E0031`) ;
- les établissements Seveso étaient cherchés sur les codes « 1 » et « 2 » alors que l'API renvoie des libellés : `presenceSeveso` valait toujours `false`.

## Décision

> Seules les installations soumises à **autorisation** ou à **enregistrement** comptent. En exploitation, elles déclenchent le risque technologique à **250 m au plus** du centroïde. En exploitation, en fin d'exploitation ou d'état non renseigné, elles déclenchent la pré-sélection pollution à **100 m au plus**.

| `regime` | `etatActivite` | Risque technologique | Pré-sélection pollution |
|----------|----------------|----------------------|-------------------------|
| Autorisation, Enregistrement | « En exploitation avec titre », « En exploitation sans titre » | Oui à 250 m au plus | Oui à 100 m au plus |
| Autorisation, Enregistrement | « En fin d'exploitation » | Non | Oui à 100 m au plus |
| Autorisation, Enregistrement | non renseigné | Non | Oui à 100 m au plus |
| « Autres régimes », « Non ICPE », régime ou état non reconnu | — | Non | Non |

Une installation fermée ne présente plus de risque d'exploitation, mais elle a pu polluer. Le risque d'exploitation porte plus loin qu'une pollution des sols, d'où deux rayons : celui de la pollution rejoint celui de CASIAS (100 m, ADR-0056). Le SIS garde son rayon de 1 km dans les deux règles.

Les scores du critère ne changent pas : site à risque, très négatif pour l'habitat, les équipements publics, culturels et les locaux d'activité, positif pour l'industrie, la renaturation et le photovoltaïque ; neutre partout sinon.

L'adapter ne porte aucune règle : il classe chaque fiche (`icpe.classification.ts`) et expose `distancesParCategorie`, la distance de l'installation la plus proche par catégorie (`enExploitation`, `fermee`, `etatNonRenseigne`). Chaque service applique son rayon (`RAYON_ICPE_RISQUE_METRES`, `RAYON_ICPE_POLLUTION_METRES`, shared-types) et ses catégories. La lecture se fait en une page de 1 000 fiches, avec un avertissement si l'API en annonce davantage ; les Seveso se lisent sur leurs libellés.

**Pas de nouvelle version d'algorithme** : ni la matrice, ni les poids, ni les seuils ne changent, seule la donnée d'entrée d'un critère est corrigée (précédent : ADR-0047).

### Effet mesuré

Part des 400 parcelles, selon le rayon appliqué à la nouvelle règle (**en gras**, le rayon retenu) :

| | Avant | 100 m | 250 m | 500 m | 1 000 m |
|---|-------|-------|-------|-------|---------|
| Risque technologique | 67 % | 30 % | **34 %** | 43 % | 64 % |
| Pré-sélection pollution | 74,5 % | **49 %** | 53 % | 64,5 % | 77,5 % |

133 parcelles sur 400 perdent le risque technologique et 101 la pré-sélection pollution ; aucune ne les gagne. Le reste tient aux autres sources : SIS à 1 km (29 %), CASIAS à 100 m (35 %), ADEME (2 %). Une installation en exploitation à 250 m au plus, hors SIS, classe 19 parcelles (5 %) ; une installation à 100 m au plus, sans autre source, en signale 4 (1 %). Aucune parcelle n'est signalée du seul fait d'une installation d'état non renseigné.

## Options envisagées

### Option A — autorisation ou enregistrement, selon l'état d'activité (retenue)

- Avantages : le critère retrouve un sens (« une installation soumise à autorisation ou enregistrement fonctionne à proximité ») ; à rayon inchangé (500 m), 24 points de sites en moins en risque technologique, 10 en moins en pré-sélection pollution ; règle lisible, en un tableau.
- Inconvénients : dépend de libellés que GéoRisques ne documente pas ; un libellé nouveau est écarté sans bruit.

### Option B — garder « Autres régimes » pour la pré-sélection pollution

- Avantages : couvrirait le régime de déclaration, si c'est bien ce que ce libellé recouvre.
- Inconvénients : rien ne le confirme ; 36 % des parcelles ont une telle fiche à 500 m, la pré-sélection remonterait à 71 % (59 % pour le risque si on les y comptait aussi). Écartée, à rouvrir après confirmation de GéoRisques.

### Option C — un rayon par usage, 250 m pour le risque et 100 m pour la pollution (retenue, avec A)

- Avantages : arbitrage de l'équipe produit ; 9 points de sites en moins en risque technologique et 15 en moins en pré-sélection pollution, par rapport à 500 m ; la pollution suit le rayon de CASIAS.
- Inconvénients : deux seuils à expliquer ; une installation en exploitation entre 100 et 250 m classe le site à risque sans proposer « Oui » à la question sur la pollution.

### Option D — ne compter que les Seveso

- Avantages : signal le plus fort.
- Inconvénients : 22 parcelles sur 400 ont un établissement Seveso à 1 km ; le critère ne distinguerait presque plus rien.

### Option E — un rayon unique de 500 m, réglable hors production pour le comparer à 100 m et 1 000 m

- Avantages : l'équipe produit voit l'effet sur des sites qu'elle connaît avant de trancher.
- Inconvénients : un paramètre de route, un marqueur dans la réponse, un parcours sans cache ni enregistrement et un panneau, tous à retirer ensuite. Développée puis retirée avant fusion : l'arbitrage est venu de la mesure.

## Conséquences

### Positives

- La fiche la plus proche n'est plus manquée dans les secteurs denses, et `presenceSeveso` / `nombreSeveso` deviennent justes.
- Les deux rayons vivent dans un même fichier de shared-types, là où deux seuils identiques étaient écrits en dur dans deux services.

### Négatives / Risques

- Les distances partent du **centroïde** : sur un grand site, une installation proche de sa limite mais à plus de 250 m (ou 100 m) du centroïde n'est pas vue. Un rayon court accentue cet effet, déjà noté pour CASIAS (ADR-0056).
- **Géocodage par défaut** : à Marseille (`13205821D0023`), 127 des 137 fiches sont placées au même point, à 139 m de la parcelle. Une installation mal positionnée déclenche ou manque la règle, d'autant plus que le rayon est court.
- Les indices de mutabilité changent pour les sites qui perdent le critère, sans changement de version d'algorithme : deux évaluations d'un même site, avant et après, ne sont pas comparables sur ce critère.
- Données brutes restituées aux intégrateurs (`risquesGeorisques.icpe`) : `plusProche`, `distancePlusProche`, `icpeProches` et `nombreIcpe` portent toujours sur toutes les fiches. S'y ajoutent `distancesParCategorie` (champ nouveau) et la correction des deux champs Seveso.

### Migration

Aucune : les booléens sont recalculés à chaque enrichissement, les caches (24 h) expirent seuls. La table attributaire suit au fil des ré-enrichissements (carte Metabase 245).

## Liens

- Classement : `apps/api/src/enrichissement/adapters/georisques/icpe/icpe.classification.ts`
- Règles : `services/risques-technologiques/risques-technologiques.calculator.ts`, `services/pollution/pollution-detection.service.ts`
- Rayons : `packages/shared-types/src/enrichissement/constants/rayon-icpe.constants.ts`
- Documentation : `docs/enrichissement.md` (sections 6 et 7), ADR-0056, [API GéoRisques](https://www.georisques.gouv.fr/doc-api)
