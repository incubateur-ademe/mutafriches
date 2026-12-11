# Documentation Module Enrichissement - Mutafriches

## Vue d'ensemble

Le module d'enrichissement est le cœur de Mutafriches. Il enrichit automatiquement les données d'une parcelle cadastrale en interrogeant une dizaine d'**APIs publiques externes** (dont GéoRisques, dont 16 endpoints sont appelés) et **12 bases locales** (9 PostGIS spatiales, les référentiels communaux LOVAC et zonage ABC, et les parcelles des personnes morales), importées au déploiement (ADR-0050). La liste fait foi dans « Bases Locales » ci-dessous.

**Endpoint** : `POST /enrichissement`
**Entrée** : Identifiant(s) cadastral(s) — mono-parcelle ou multi-parcelle (1 à 60 parcelles via l'API, 20 sur la carte)
**Sortie** : Site enrichi avec l'ensemble des critères de mutabilité déductibles automatiquement (les critères complémentaires — pollution, état bâti, paysage, trame verte et bleue, etc. — sont saisis manuellement lors de l'évaluation)

---

## Architecture Générale

### Flow d'exécution

```
1. Vérification cache (24h TTL)
   ↓ Cache miss
2. CADASTRE (OBLIGATOIRE) - Initialisation site
   ├─ Mono-parcelle : chargement direct
   └─ Multi-parcelle : chargement toutes parcelles,
      calcul centroïde, géométrie union, parcelle prédominante
   ↓
3. Enrichissement SÉQUENTIEL des domaines (dans l'ordre du code) :
   ├─ ÉNERGIE (Enedis + référentiel local réseaux de chaleur)
   ├─ TRANSPORT (Service Public + IGN + IGN Itinéraire + data.gouv)
   │    └─ ITE FRET (référentiel local raw_ite_fret, Cerema)
   ├─ URBANISME (LOVAC + Zonage ABC logement + BPE)
   ├─ RISQUES NATURELS (RGA + Cavités + Inondation)
   ├─ RISQUES TECHNOLOGIQUES (SIS + ICPE)
   ├─ GEORISQUES BRUT (13 APIs pour intégrateurs)
   ├─ ZONAGES (Environnemental + Patrimonial + Réglementaire)
   ├─ POLLUTION (ADEME + SIS + ICPE + CASIAS)
   ├─ ENR / ZAER (Géoplateforme WFS)
   ├─ CLIMAT / ICU (référentiel local raw_icu, informatif)
   ├─ QPV (référentiel local raw_qpv, ANCT)
   ├─ SATURATION RÉSEAU EnR (référentiel local raw_zones_contrainte_enr, Enedis/RTE)
   ├─ ZAE (référentiel local raw_zae, Cerema Fusac)
   └─ PROPRIÉTÉ (référentiel local raw_parcelles_personnes_morales, DGFiP, non noté)
   ↓
4. Construction DTO + Logging
   ↓
5. Retour résultat + Mise en cache
   ↓
6. Table attributaire : ligne rafraîchie si le site est évalué ou partenaire
   (non bloquant, ignoré sinon ; cf. docs/table-attributaire.md)
```

> **Note sur la parallélisation** : les domaines sont exécutés **séquentiellement** par
> l'orchestrateur (`await` chaînés dans `enrichissement.service.ts`). La parallélisation
> (`Promise.allSettled`) n'intervient qu'**à l'intérieur** de certains domaines : Risques
> naturels (6 APIs), Risques technologiques (2), GéoRisques brut (13), Pollution (4) et
> Zonages (3 sous-services).

### Gestion des erreurs

**Statuts d'enrichissement** :
- `SUCCES` : Aucune source échouée
- `PARTIEL` : Certaines sources échouées, mais données disponibles
- `ECHEC` : Aucune donnée disponible (cadastre introuvable)

**Métadonnées retournées** :
- `sourcesUtilisees` : Liste des sources ayant réussi
- `sourcesEchouees` : Liste des sources en échec
- `champsManquants` : Champs non renseignés

### Surveillance des sources

Chaque route appelée par un adapter a sa sonde dans `API_MONITORING_ENTRIES`
(`apps/api/src/donnees-externes/api-monitoring.config.ts`), relevée chaque jour : statut HTTP,
temps de réponse et forme de la réponse. En production, une sonde en panne ou un référentiel vide
ouvre une issue GitHub, fermée seule au retour à la normale (ADR-0062). Une route ajoutée à un
adapter sans sonde casse `pnpm test`. Exploitation :
[`ops/monitoring-sources-externes.md`](./ops/monitoring-sources-externes.md).

### Cache

- **TTL** : 24 heures
- **Clé** : identifiant(s) cadastral(aux) **normalisé(s)** (`normalizeParcelId`, section `0X` → `X`). La normalisation est appliquée à l'entrée du controller, donc le stockage et la lecture partagent toujours la même forme canonique quel que soit le client (UI, intégrateurs, prefetch). Ne JAMAIS indexer ou interroger le cache avec un identifiant brut : un mélange brut/normalisé produit un cache miss systématique.
- **Critères de validité** : statut=SUCCES, sources_echouees vide, date < TTL
- **`acceptDegradedCache`** : si `true`, accepte aussi les statuts PARTIEL/ECHEC avec données (utilisé par les pages partenaires pré-chauffées via le script de prefetch, où la fraîcheur prime sur la complétude)
- **Logging non-bloquant** : enregistrement en base pour analytics

---

## 1. Domaine CADASTRE

### Responsabilité
Récupérer les données cadastrales de base et initialiser l'objet Site (mono ou multi-parcelle).

### APIs utilisées

| API | Source | Données récupérées |
|-----|--------|-------------------|
| **IGN Cadastre** | `cadastre.data.gouv.fr` | Identifiant, commune, code INSEE, surface, géométrie, coordonnées (centroïde) |
| **BDNB** | `bdnb.io` | Surface bâtie |

### Règles de gestion

1. **Récupération cadastre** (OBLIGATOIRE)
   - Normalisation identifiant : padding de la section avec `padParcelleSection()`
   - Extraction du centroïde pour les coordonnées
   - Si échec → ERREUR `CADASTRE_INTROUVABLE`, arrêt de l'enrichissement

2. **Surface bâtie** (OPTIONNEL)
   - Lecture du cache `cache_bdnb_parcelles` (TTL 30 jours, ADR-0052), puis BDNB pour les seules parcelles absentes ou périmées, par appels groupés de 10 parcelles
   - Une parcelle non bâtie (surface 0) est une réponse valide, mise en cache comme les autres
   - Si la BDNB échoue (quota, panne) : valeur périmée du cache conservée si elle existe, sinon champ `surfaceBati` reste `undefined`, pas d'arrêt

### Format de l'identifiant parcellaire

L'identifiant (IDU) suit le découpage du cadastre, identique sur tout le territoire :

| Position | Longueur | Contenu | Exemple (`97416000EL0140`) |
|----------|----------|---------|----------------------------|
| 1 à 5 | 5 | **Code INSEE de la commune** | `97416` (Saint-Pierre, La Réunion) |
| 6 à 8 | 3 | Préfixe (`000`, ou code d'une commune absorbée) | `000` |
| 9 à 10 | 2 | Section (une lettre est précédée d'un zéro : `0A`) | `EL` |
| 11 à 14 | 4 | Numéro de parcelle | `0140` |

**Règle** : le code INSEE est toujours les **5 premiers caractères** de l'identifiant, outre-mer
compris. Aucun cas particulier par territoire.

- Le cadastre (DGFiP, IGN) code le département sur 2 caractères et la commune sur 3 : `97` + `416`.
  L'INSEE découpe les mêmes 5 caractères en `974` + `16`. Les deux lectures donnent `97416` ;
  mélanger les deux (département sur 3, commune sur 3) donne un code à 6 caractères, que l'IGN
  refuse. C'est l'erreur qui a fait échouer toutes les parcelles d'outre-mer de novembre 2025 à
  décembre 2026.
- L'identifiant fait 14 caractères, ou 13 quand la section d'une lettre est écrite sans son zéro
  (`97209000A0003`). `padParcelleSection()` remet le zéro avant tout appel au cadastre.
- Le département affiché à l'utilisateur reste le département administratif (`974`), lu sur le code
  INSEE et non sur le découpage cadastral.
- Corse : `2A` ou `2B` à la place de `20` (`2A004000AC0045`). Paris, Lyon, Marseille :
  l'identifiant porte le code de l'arrondissement, ramené au code de la commune pour l'IGN.

Couverture vérifiée au cadastre de l'IGN (apicarto, décembre 2026) :

| Territoire | Codes INSEE | Au cadastre IGN | Exemple |
|------------|-------------|-----------------|---------|
| Guadeloupe | `971xx` | Oui | `97105000AT0143` (Basse-Terre) |
| Martinique | `972xx` | Oui | `97209000BH0011` (Fort-de-France) |
| Guyane | `973xx` | Oui | `97302000AL0013` (Cayenne) |
| La Réunion | `974xx` | Oui | `97416000EL0140` (Saint-Pierre) |
| Mayotte | `976xx` | Oui | `97611000AO0161` (Mamoudzou) |
| Saint-Barthélemy | `97701` | Oui | `97701000AE0202` |
| Saint-Martin | `97801` | Oui | `97801000BP0001` |
| Saint-Pierre-et-Miquelon | `975xx` | **Non** : aucune parcelle renvoyée | — |
| Wallis-et-Futuna, Polynésie française, Nouvelle-Calédonie | `986xx`, `987xx`, `988xx` | **Non** : code refusé par l'IGN | — |

Un site des territoires absents échoue en `CADASTRE_INTROUVABLE` : la suite à donner est tracée
dans `docs/SUJETS-A-TRAITER.md`.

### Mode multi-parcelle

Lorsque plusieurs identifiants sont fournis (2 à 60 parcelles), le service effectue des calculs supplémentaires (cadastre interrogé par lots de 10 appels simultanés ; surface bâtie lue en cache puis demandée à la BDNB par appels groupés) :

1. **Chargement** : toutes les parcelles sont récupérées via l'API Cadastre
2. **Parcelle prédominante** : la parcelle avec la plus grande surface
3. **Commune prédominante** : la commune avec la plus grande surface cumulée (par code INSEE)
4. **Centroïde du site** : centre géométrique de l'union de toutes les parcelles
5. **Géométrie union** : polygone agrégé de l'ensemble des parcelles

Les enrichissements suivants utilisent des coordonnées différentes selon le domaine :
- **Énergie / Transport / Urbanisme / Risques techno / Pollution** : centroïde + géométrie union
- **Risques naturels (RGA / Cavités / Inondation)** : coordonnées de la parcelle prédominante
- **Zonages environnemental / patrimonial** : géométrie union
- **Zonage réglementaire** : parcelle prédominante
- **ENR / ZAER** : géométrie de la parcelle prédominante ou centroïde

### Champs enrichis

```typescript
{
  identifiantParcelle: string    // Ex: "25056000HZ0346" (mono) ou "ID1,ID2,ID3" (multi)
  codeInsee: string              // Ex: "25056" (commune prédominante en multi)
  commune: string                // Ex: "Besançon"
  surfaceSite: number            // Surface totale en m² (somme en multi)
  surfaceBati?: number           // Surface bâtie en m² (optionnel)
  coordonnees: {
    latitude: number             // WGS84 (centroïde en multi)
    longitude: number            // WGS84
  }
  geometrie: GeometrieParcelle   // GeoJSON complet

  // Champs spécifiques multi-parcelle
  identifiantsParcelles?: string[]      // Ex: ["25056000HZ0346", "25056000HZ0347"]
  nombreParcelles?: number              // Ex: 2
  parcellePredominante?: string         // Identifiant de la plus grande parcelle
  communePredominante?: string          // Nom de la commune prédominante
  geometrieSite?: GeometrieParcelle     // Géométrie union (polygone agrégé)
}
```

---

## 2. Domaine ÉNERGIE

### Responsabilité
Calculer la distance au point de raccordement électrique et au réseau de chaleur urbain les plus proches.

### Sources utilisées

| Source | Type | Données récupérées |
|--------|------|-------------------|
| **Enedis** | API externe (`data.enedis.fr`) | Distance raccordement électrique (postes HTA + lignes BT aériennes et souterraines) |
| **France Chaleur Urbaine** | Référentiel local (`raw_reseaux_chaleur`) | Tracés des réseaux de chaleur et de froid urbains |

### Règles de gestion

#### 2.1 Raccordement électrique

1. **Prérequis** : Coordonnées parcelle disponibles
   - Si manquantes → échec, champ `distanceRaccordementElectrique` non renseigné

2. **Calcul distance**
   - Recherche postes électriques (HTA, rayon 5 km) et lignes BT aériennes et souterraines
     (rayon 500 m) : en zone urbaine dense, le réseau BT est souvent entièrement enterré
   - Distance fournie par l'API (`_geo_distance`, au tracé pour les lignes) ; la plus courte,
     tous réseaux confondus, est retenue
   - Retour : distance en mètres
   - Piège : Data-Fair sert `geometry` en **chaîne JSON**, pas en objet. Lire `_geo_distance`
     et `_geopoint` ; un filtre sur `geometry.coordinates` écartait tous les postes jusqu'en v1.39.

3. **Aucune infrastructure dans les rayons** → `null`, jamais une distance sentinelle.
   C'est un succès de recherche : le champ compte dans la fiabilité, et l'algorithme le
   ramène à la tranche « au-delà de 5 km ». Une sentinelle (999 km, jusqu'en v1.33)
   remontait telle quelle jusqu'à l'affichage utilisateur.

#### 2.2 Réseau de chaleur urbain

1. **Prérequis** : Coordonnées parcelle disponibles
   - Si manquantes → échec, champ `distanceReseauChaleur` non renseigné

2. **Calcul** : `ST_Distance` sur le référentiel local `raw_reseaux_chaleur` (rayon 5 km),
   alimenté depuis France Chaleur Urbaine par `pnpm db:reseaux-chaleur:import`.
   L'appel live `/v1/eligibility` a été abandonné : il mesure la distance sur une géométrie
   partielle pour environ 8 % des réseaux (ADR-0037).

3. **Aucun réseau dans le rayon** → `null`. **C'est un succès, pas une source échouée** : le
   marquer en échec invaliderait le cache strict de tous les sites hors réseau de chaleur.
   18 % des réseaux n'ont pas de tracé publié (seule la chaufferie est localisée) : pour
   ceux-là, `trace_complet` vaut `false` et la distance obtenue est un majorant.

4. **Scoring** : seuil de 500 m, en mètres de bout en bout (aucune conversion en km).
   `null` est ramené à la tranche « >= 500 m » à la frontière de l'algorithme.

### Champs enrichis

```typescript
{
  distanceRaccordementElectrique: number | null // Distance en mètres, null si hors rayons
  distanceReseauChaleur?: number | null        // Distance en mètres, null si non exploitable
}
```

---

## 3. Domaine TRANSPORT

### Responsabilité
Déterminer l'accessibilité de la parcelle (centre-ville, autoroute, transports en commun).

### APIs utilisées

| API | Source | Données récupérées |
|-----|--------|-------------------|
| **API Service Public** | `service-public.fr` | Coordonnées mairie (centre-ville) |
| **IGN WFS** | `geoservices.ign.fr` | Tronçons autoroutiers et bretelles (BD TOPO) |
| **IGN Itinéraire** | `data.geopf.fr/navigation` | Distance par la route jusqu'aux entrées d'autoroute |
| **Transport data.gouv** | Base locale PostGIS | Arrêts de transport en commun (import data.gouv.fr) |

### Règles de gestion

#### 3.1 Centre-ville

**Algorithme** :
1. Récupérer la mairie principale de la commune via son code INSEE
2. Calculer distance Haversine entre parcelle et mairie
3. `siteEnCentreVille = distance <= 1000m`

La requête filtre côté serveur sur le type de service (`search(pivot, "mairie")`) : une grande
commune compte jusqu'à 250 fiches dans l'annuaire (CAF, tribunaux, gendarmeries…) et la mairie
ne figure pas forcément dans la première page. Seul le type fait foi, pas le nom de la fiche
(« Point-justice de la mairie de… » n'est pas une mairie). Quand une commune nouvelle compte
plusieurs fiches mairie (annexes, déléguées), la principale est la première par
`ancien_code_pivot` (`mairie-14098-01`). Paris, Lyon et Marseille sont interrogées au code de
la commune : la référence est la mairie centrale, pas celle de l'arrondissement.

**Constantes** :
```typescript
SEUIL_CENTRE_VILLE_M = 1000  // 1 km
```

#### 3.2 Distance par la route à l'accès autoroutier

Service `AccesAutoroutierService`, cf. ADR-0047.

**Algorithme** :
1. Pour chaque rayon (5, 15 puis 50 km), récupérer les tronçons `Type autoroutier` et `Bretelle` via IGN WFS, filtrés côté serveur (`DWITHIN`, cf. ADR-0028)
2. En déduire les entrées (`AccesAutoroutierCalculator`) : tête des bretelles d'insertion, orientées par `sens_de_circulation`, et origine des chaussées sans amont
3. Calculer l'itinéraire le plus court en voiture (IGN Itinéraire) vers les entrées, de la plus proche à vol d'oiseau à la plus lointaine, jusqu'à ce que le vol d'oiseau dépasse la meilleure route (4 appels au plus)
4. Arrêter dès que la meilleure route tient dans le rayon, sinon passer au rayon suivant
5. Retour :
   - distance en mètres par la route ;
   - `null` si aucune entrée dans 50 km (scoré « au-delà de 5 km ») ;
   - `undefined` si le WFS échoue ;
   - distance à vol d'oiseau si aucun itinéraire n'aboutit (source `IGN Itinéraire` en échec).

**Constantes** :
```typescript
RAYONS_RECHERCHE_ACCES_AUTOROUTIER_M = [5000, 15000, 50000]
MAX_ITINERAIRES_ACCES_AUTOROUTIER = 4  // quota IGN ~10 requêtes/s par IP
```

#### 3.3 Distance transport en commun

**Algorithme** :
1. Recherche arrêts dans rayon de 2 km via requête PostGIS
2. Si aucun arrêt trouvé → `null` (= recherche OK, aucun résultat)
3. Si arrêt trouvé → distance en mètres
4. Si erreur technique → `undefined`

**Constantes** :
```typescript
RAYON_RECHERCHE_TRANSPORT_M = 2000  // 2 km
```

**Seuils de catégorisation** (pour algorithme mutabilité) :
- `< 500m` : très bien desservi
- `500m - 1km` : correctement desservi
- `> 1km` : mal desservi

#### 3.4 Distance ITE fret

Le service `IteFretEnrichissementService` (source `ITE_FRET`, champ `distanceIte`) interroge
le référentiel local `raw_ite_fret` (base Cerema ITE 3000) et croise la distance à
l'installation terminale embranchée avec son état. Réactivé dans l'algorithme en v1.11.

- `< 1 km` en bon état / `< 1 km` en mauvais état / `> 1 km`

### Champs enrichis

```typescript
{
  siteEnCentreVille: boolean              // true si distance mairie <= 1000m
  distanceAutoroute: number | null        // Mètres par la route, null si aucun accès dans 50 km
  distanceTransportCommun: number | null  // Distance en mètres ou null si aucun
  distanceIte?: "moins-1km-bon-etat" | "moins-1km-mauvais-etat" | "plus-1km"
}
```

---

## 4. Domaine URBANISME

### Responsabilité
Évaluer le dynamisme urbain de la zone (logements vacants, tension du marché du logement, commerces/services).

### APIs utilisées

| API | Source | Données récupérées |
|-----|--------|-------------------|
| **LOVAC** | Base locale (table `raw_lovac`) | Taux de logements vacants par commune (import annuel `pnpm db:lovac:import`) |
| **Zonage ABC logement** | Base locale (table `raw_zonage_abc`) | Zonage A/Abis/B1/B2/C (tension du marché du logement) par commune (import `pnpm db:zonage-abc:import`) |
| **BPE** | Base locale PostGIS | Commerces et services de proximité (Base Permanente des Équipements INSEE) |

### Règles de gestion

#### 4.1 Taux logements vacants (LOVAC)

Depuis la v1.21, LOVAC est lue depuis le référentiel local `raw_lovac` (import annuel via
`pnpm db:lovac:import`) et non plus via l'API tabulaire data.gouv.fr, rate-limitée sous charge
réelle (cf `docs/adr/`).

**Algorithme** :
1. Recherche données LOVAC par code INSEE (prioritaire) ou nom commune dans `raw_lovac`
2. Vérification données exploitables (non secrétisées)
   - Données secrétisées si valeurs `-1` ou `0` pour logements vacants/total
3. Calcul : `tauxVacance = (nombreLogementsVacants / nombreLogementsTotal) * 100`
4. Arrondi à 1 décimale

**Catégorisation** (pour information) :
- `< 8%` : Faible vacance
- `8% - 10%` : Vacance moyenne
- `> 10%` : Forte vacance

#### 4.2 Zonage ABC logement

**Source** : référentiel local `raw_zonage_abc`, importé depuis le CSV data.gouv.fr
(« Liste des communes selon le zonage ABC », DGALN) via `pnpm db:zonage-abc:import`.
L'appel live à l'API tabulaire a été supprimé : il timeoutait sous charge (ADR-0032).

**Algorithme** :
1. Recherche du zonage de la commune via son code INSEE
2. Retour de la zone : `Abis`, `A`, `B1`, `B2` ou `C` (tension décroissante du marché)
3. Si commune absente du référentiel → `null` (recherche effectuée, compte pour la fiabilité)
4. Si erreur de lecture en base → `undefined` (champ manquant)

**Attention** : dans le CSV source, le nom de la colonne portant la valeur contient le millésime
du zonage et change à chaque arrêté. Le script d'import la résout par motif (`/zonage.*en vigueur/i`),
jamais en dur, et refuse d'écraser la table si le fichier fait moins de 30 000 communes.
Le millésime retenu est stocké en base (colonne `millesime`) pour tracer la version en vigueur.

**Valeurs** (`ZonageAbcLogement`) : `abis` | `a` | `b1` | `b2` | `c`

#### 4.3 Proximité commerces/services (BPE)

**Algorithme** :
1. Recherche PostGIS dans rayon de 500m autour de la parcelle
2. Codes BPE recherchés :
   - **Alimentation** : B104, B105, B201, B202, B204, B206, B207 (hypermarché, supermarché, épicerie, boulangerie, boucherie, poissonnerie)
   - **Services** : A203 (banque), A206-A208 (poste), D307 (pharmacie)
3. `proximiteCommercesServices = true` si au moins 1 établissement trouvé

**Constantes** :
```typescript
RAYON_RECHERCHE_COMMERCES_M = 500  // 500m (distance de marche standard)
```

### Champs enrichis

```typescript
{
  tauxLogementsVacants: number        // Taux en % (ex: 12.5)
  zonageAbcLogement?: "abis" | "a" | "b1" | "b2" | "c"  // Tension du marché du logement
  proximiteCommercesServices: boolean // true si commerce/service à moins de 500m
}
```

---

## 5. Domaine RISQUES NATURELS

### Responsabilité
Évaluer les risques naturels via 3 critères indépendants : RGA, Cavités souterraines et Inondation.

### APIs utilisées

| API | Source | Données récupérées |
|-----|--------|-------------------|
| **GeoRisques RGA** | `georisques.gouv.fr` | Retrait-Gonflement des Argiles |
| **GeoRisques Cavités** | `georisques.gouv.fr` | Cavités souterraines (nombre + distance) |
| **GeoRisques TRI** | `georisques.gouv.fr` | Territoires à Risque Important d'inondation |
| **GeoRisques AZI** | `georisques.gouv.fr` | Atlas des Zones Inondables |
| **GeoRisques PAPI** | `georisques.gouv.fr` | Programmes d'Actions de Prévention des Inondations |
| **GeoRisques PPR** | `georisques.gouv.fr` | Plans de Prévention des Risques naturels couvrant le site (`/gaspar/pprn`) |

Les 6 APIs sont appelées en parallèle via `Promise.allSettled()`.

### Règles de gestion

#### 5.1 Retrait-Gonflement Argiles (RGA)

**Algorithme** :
1. Interrogation API GeoRisques par coordonnées (point)
2. Transformation aléa GeoRisques → Niveau risque :
   - `"Fort"` → `RisqueRetraitGonflementArgile.FORT`
   - `"Moyen"` ou `"Faible"` → `RisqueRetraitGonflementArgile.FAIBLE_OU_MOYEN`
   - Autre / `"Nul"` → `RisqueRetraitGonflementArgile.AUCUN`

#### 5.2 Cavités souterraines

**Algorithme** :
1. Recherche cavités dans rayon de 1 km
2. Transformation basée sur distance la plus proche :
   - `distance <= 500m` → `RisqueCavitesSouterraines.OUI`
   - `distance > 500m` ou aucune cavité → `RisqueCavitesSouterraines.NON`

**Constantes** :
```typescript
GEORISQUES_RAYONS_DEFAUT.CAVITES = 1000  // 1 km
SEUIL_CAVITES_METRES = 500               // 500 m (shared-types)
```

#### 5.3 Risque Inondation

**Algorithme** :
1. Interrogation parallèle de 4 sources d'inondation :
   - **TRI** : Territoires à Risque Important d'inondation
   - **AZI** : Atlas des Zones Inondables
   - **PAPI** : Programmes d'Actions de Prévention des Inondations
   - **PPR** : Plans de Prévention des Risques naturels couvrant le site et l'inondation (modèles `PPRN-I`, `PPRN-L`, `PPRN-Multi`, ADR-0060). Un PPR technologique, minier, incendie ou argiles ne compte pas
2. Combinaison avec opérateur OU :
   - Si au moins une source indique une exposition → `RisqueInondation.OUI`
   - Sinon → `RisqueInondation.NON`

### Champs enrichis

```typescript
{
  risqueRetraitGonflementArgile: "aucun" | "faible-ou-moyen" | "fort"
  risqueCavitesSouterraines: "non" | "oui"
  risqueInondation: "non" | "oui"
}
```

---

## 6. Domaine RISQUES TECHNOLOGIQUES

### Responsabilité
Détecter les risques technologiques (pollution industrielle, sols pollués).

### APIs utilisées

| API | Source | Données récupérées |
|-----|--------|-------------------|
| **GeoRisques SIS** | `georisques.gouv.fr` | Secteurs d'Information sur les Sols |
| **GeoRisques ICPE** | `georisques.gouv.fr` | Installations Classées pour la Protection de l'Environnement |

### Règles de gestion

#### 6.1 Secteurs d'Information sur les Sols (SIS)

**Algorithme** :
1. Recherche SIS dans rayon de 1 km
2. Retour : `presenceSis = true/false`

**Constantes** :
```typescript
GEORISQUES_RAYONS_DEFAUT.SIS = 1000  // 1 km
```

#### 6.2 Installations Classées (ICPE)

L'API GéoRisques renvoie sous le nom d'« installations classées » des fiches de tous régimes.
Seules celles soumises à **autorisation** ou à **enregistrement** comptent (ADR-0059) :

| `regime` | `etatActivite` | Catégorie | Risque technologique | Pré-sélection pollution |
|----------|----------------|-----------|----------------------|-------------------------|
| Autorisation ou Enregistrement | « En exploitation avec titre », « En exploitation sans titre » | `enExploitation` | Oui | Oui |
| Autorisation ou Enregistrement | « En fin d'exploitation » | `fermee` | Non | Oui |
| Autorisation ou Enregistrement | non renseigné | `etatNonRenseigne` | Non | Oui |
| « Autres régimes », « Non ICPE » | toujours non renseigné | écartée | Non | Non |

Un régime ou un état d'activité non reconnu est écarté : la spec GéoRisques ne publie aucune
liste fermée de ces libellés.

**Algorithme** (`IcpeService`, `icpe.classification.ts`) :
1. Recherche dans un rayon de 1 km, en **une seule page** de 1 000 fiches : l'API ne trie pas
   par distance, une page de 100 pouvait cacher la fiche la plus proche (137 fiches à 1 km dans
   le centre de Marseille)
2. Calcul de la distance de chaque fiche au centroïde
3. Retour : `distancesParCategorie` (`enExploitation`, `fermee`, `etatNonRenseigne`), la distance
   en mètres de l'installation la plus proche de chaque catégorie retenue

`plusProche`, `distancePlusProche`, `icpeProches` et `nombreIcpe` portent toujours sur **toutes**
les fiches, tous régimes confondus : les données restituées brutes ne sont pas filtrées.
`presenceSeveso` et `nombreSeveso` se lisent sur les libellés « Seveso seuil haut » et « Seveso
seuil bas ».

**Constantes** :
```typescript
GEORISQUES_RAYONS_DEFAUT.ICPE = 1000   // Rayon de recherche : 1 km
GEORISQUES_TAILLE_PAGE_ICPE = 1000     // Toutes les fiches en une page
RAYON_ICPE_RISQUE_METRES = 250         // Rayon de la règle du risque (shared-types)
```

#### 6.3 Évaluation risque final

**Algorithme de combinaison** :
```
presenceRisquesTechnologiques = true SI :
  - presenceSis = true (rayon de 1 km) OU
  - distancesParCategorie.enExploitation <= 250 m

Sinon : false
```

Une installation fermée ne porte plus de risque d'exploitation : elle ne déclenche que la
pré-sélection pollution (domaine suivant).

### Champs enrichis

```typescript
{
  presenceRisquesTechnologiques: boolean  // SIS à moins de 1 km OU ICPE classée en exploitation à 250 m au plus
}
```

---

## 7. Domaine POLLUTION

### Responsabilité
Détecter si le site est référencé comme potentiellement pollué (4 sources combinées). Le
booléen n'est pas noté : il propose « Oui » d'office à la question « Présence de pollution »,
que l'utilisateur confirme ou corrige, et alimente l'export CNIG (« pollution supposée »).

### Sources utilisées

| Source | Type | Données récupérées |
|--------|------|-------------------|
| **ADEME Sites Pollués** | Base locale PostGIS | Sites pollués géolocalisés (BASOL) |
| **GeoRisques SIS** | API | Secteurs d'Information sur les Sols |
| **GeoRisques ICPE** | API | Installations Classées proximité |
| **GeoRisques CASIAS** | API (`/ssp/casias`) | Anciens sites industriels et activités de service |

### Règles de gestion

**Algorithme de détection multicritère** :

```
siteReferencePollue = true SI AU MOINS UNE condition vraie :

1. ADEME : Parcelle dans rayon de recherche d'un site ADEME pollué
2. SIS : Présence SIS (rayon 1 km)
3. ICPE : installation soumise à autorisation ou enregistrement, en exploitation, fermée
   ou d'état non renseigné, à 100 m au plus (ADR-0059)
4. CASIAS : au moins un site recensé à moins de 100m du centroïde

Opérateur logique : OU (inclusif)
```

**Constantes** :
```typescript
RAYON_ICPE_POLLUTION_METRES = 100     // Rayon de la règle ICPE pour la pollution (250 m pour le risque technologique)
GEORISQUES_RAYONS_DEFAUT.CASIAS = 100 // Seuil pollution CASIAS (ADR-0056)
```

**Détail par source** :
- `pollutionAdeme` : boolean
- `pollutionSis` : boolean
- `pollutionIcpe` : boolean (installation classée à 100 m au plus, cf. tableau du domaine
  Risques technologiques ; une installation fermée compte, elle a pu polluer)
- `pollutionCasias` : boolean (si au moins un site dans le rayon)

**CASIAS : un rayon court, par construction.** L'inventaire recense des activités passées
(garages, ateliers, dépôts), sans pollution avérée, et il est très dense en ville : à 500 m,
80 % des parcelles analysées ont au moins un site CASIAS (88 % en centre-ville), contre 35 % à
100 m. À Trélazé (49), une seule fiche localisée à la rue, sans numéro, touche 69 des 101
parcelles analysées à 500 m. Le rayon de l'appel est le seuil lui-même : le total vient du champ `results` de la
réponse, une courte page suffit et aucune distance n'est recalculée. Sur un grand site, un
ancien établissement situé à plus de 100 m du centroïde n'est pas vu. Mesures et arbitrage :
ADR-0056.

### Champs enrichis

```typescript
{
  siteReferencePollue: boolean  // true si AU MOINS 1 source détecte pollution
}
```

---

## 8. Domaine ZONAGES

### Responsabilité
Identifier les zonages réglementaires, environnementaux et patrimoniaux.

### Sous-domaines

#### 8.1 Zonage Environnemental

**API** : API Carto Nature (`https://apicarto.ign.fr/api/nature`, spec : `https://apicarto.ign.fr/api/doc/nature.yml`)

**Routes interrogées** (`ROUTES_API_CARTO_NATURE`, en `POST` avec la géométrie du site) :

| Détection | Routes |
|-----------|--------|
| Natura 2000 | `/nature/natura-habitat` (directive Habitats), `/nature/natura-oiseaux` (directive Oiseaux) |
| ZNIEFF | `/nature/znieff1`, `/nature/znieff2` |
| Parc naturel régional | `/nature/pnr` |
| Réserve naturelle | `/nature/rnn` (hors Corse, périmètres de protection compris), `/nature/rnc` (Corse) |

Non interrogées : `/nature/pn` (parcs nationaux) et `/nature/rncf` (réserves de chasse et de faune sauvage). Les réserves naturelles régionales ne sont servies par aucune route (ADR-0061).

**Algorithme de priorité** (`ZonageEnvironnementalCalculator`) :
```
1. Si Natura 2000 → "natura-2000"
2. Si ZNIEFF type 1 ou 2 → "znieff-type-1-2"
3. Si parc naturel régional → "parc-naturel-regional"
4. Si réserve naturelle → "reserve-naturelle"
5. Sinon → "hors-zone"
```

**Échec d'une route** : une route en échec (404, délai dépassé, réponse inattendue) n'est jamais lue comme une absence de zone. La détection concernée est indéterminée, sauf si l'autre route de la même détection a trouvé une zone. Le classement s'arrête à la première détection indéterminée : `zonageEnvironnemental` est alors absent de la réponse (`undefined`) et cité dans `champsManquants`. Une zone de rang supérieur déjà trouvée conclut malgré un échec plus bas. Dans tous les cas, `ApiCartoNature` figure dans `sourcesEchouees` (ADR-0061).

**Note** : `parc-naturel-regional` n'a pas de score dans la matrice (critère ignoré au calcul) et l'ordre ci-dessus fait passer les réserves en dernier, cf. `docs/SUJETS-A-TRAITER.md`.

#### 8.2 Zonage Patrimonial

**API** : API Carto GPU (Géoportail de l'Urbanisme)

**Sources interrogées** :
- Monuments Historiques
- Sites Classés
- Sites Inscrits
- Zones de Protection du Patrimoine (ZPPAUP/AVAP/SPR)

**Algorithme de priorité** :
```
1. Si Monument Historique → "MONUMENT_HISTORIQUE"
2. Si Site Classé → "SITE_CLASSE"
3. Si Site Inscrit → "SITE_INSCRIT"
4. Si Zone Protection Patrimoine → "ZONE_PROTECTION"
5. Sinon → "AUCUN"
```

#### 8.3 Zonage Réglementaire

**API** : API Carto GPU (Géoportail de l'Urbanisme) — PLU/PLUi et Cartes Communales

**Sources interrogées** :
- Zonages PLU/PLUi (U, AU, A, N)
- Secteurs de Cartes Communales
- RNU (Règlement National d'Urbanisme)

**Algorithme** :
1. Recherche zonage PLU par code INSEE + géométrie (priorité haute)
2. Si pas de PLU → recherche secteur Carte Communale
3. Si pas de CC → vérification RNU

**Classification PLU** (avec sous-catégories pour zones U) :
- Zone **U** générique → `"zone-urbaine-u"`
- Zone **U Habitat** (UA, UB, UC, UD ou libellé contenant "habitat", "mixte", "pavillonnaire", "centre") → `"zone-urbaine-u-habitat"`
- Zone **U Équipement** (UE ou libellé contenant "équipement") → `"zone-urbaine-u-equipement"`
- Zone **U Activité** (UX, UY, UZ, UI ou libellé contenant "activité", "industrie", "artisanale") → `"zone-urbaine-u-activite"`
- Zone à vocation d'activités (destdomi="02" ou contenant "activit") → `"zone-vocation-activites"`
- Zone **AU** (À Urbaniser) → `"zone-a-urbaniser-au"`
- Zone **A** (Agricole) → `"zone-agricole-a"`
- Zone **N** (Naturelle) → `"zone-naturelle-n"`

**Classification Carte Communale** :
- Secteur constructible → `"secteur-ouvert-a-la-construction"`
- Secteur non constructible → `"secteur-non-ouvert-a-la-construction"`

**RNU ou indéterminé** → `"ne-sait-pas"`

**Orchestration** :
- Les 3 zonages sont appelés **en parallèle** via `ZonageOrchestratorService`
- Consolidation des sources utilisées/échouées

### Champs enrichis

```typescript
{
  zonageEnvironnemental?: "hors-zone" | "reserve-naturelle" | "parc-naturel-regional"
    | "parc-naturel-national" | "natura-2000" | "znieff-type-1-2" | "proximite-zone"
  zonagePatrimonial?: "non-concerne" | "monument-historique" | "site-inscrit-classe"
    | "perimetre-abf" | "zppaup" | "avap" | "spr"
  zonageReglementaire?: "zone-urbaine-u" | "zone-urbaine-u-habitat" | "zone-urbaine-u-equipement"
    | "zone-urbaine-u-activite" | "zone-vocation-activites" | "zone-a-urbaniser-au"
    | "secteur-ouvert-a-la-construction" | "secteur-non-ouvert-a-la-construction"
    | "secteur-reglement-urbanisme" | "zone-agricole-a" | "zone-naturelle-n" | "ne-sait-pas"
}
```

---

## 9. Domaine GEORISQUES BRUT

### Responsabilité
Fournir les données brutes GeoRisques pour intégrateurs avancés (ex: Benefriches).

### APIs utilisées (13 APIs en parallèle)

| API | Source | Description |
|-----|--------|-------------|
| **RGA** | GeoRisques | Retrait-Gonflement Argiles |
| **CATNAT** | GeoRisques | Catastrophes Naturelles |
| **Cavités** | GeoRisques | Cavités souterraines |
| **ICPE** | GeoRisques | Installations Classées |
| **SIS** | GeoRisques | Secteurs Info Sols |
| **MVT** | GeoRisques | Mouvements de Terrain |
| **OLD** | GeoRisques | Obligations Légales Débroussaillement (la route répond 404 hors zone d'obligation : absence, pas panne) |
| **PAPI** | GeoRisques | Programmes Action Prévention Inondations |
| **PPR** | GeoRisques | Plans de Prévention des Risques couvrant le site : naturels, technologiques et miniers (`/gaspar/pprn`, `/gaspar/pprt`, `/gaspar/pprm`, ADR-0060) |
| **TRI** | GeoRisques | Territoires à Risque Important d'inondation |
| **TRI Zonage** | GeoRisques | TRI avec zonage détaillé |
| **AZI** | GeoRisques | Atlas des Zones Inondables |
| **Zonage Sismique** | GeoRisques | Zonage Sismique France |

### Règles de gestion

- **Parallélisation** : Appel simultané des 13 APIs via `Promise.allSettled`
- **Résilience** : Échec d'une API n'affecte pas les autres
- **Retour** : Objet JSON brut agrégé avec données par API
- **Rayons** : Définis dans `GEORISQUES_RAYONS_DEFAUT` (0m à 1000m selon API)

### Champs enrichis

```typescript
{
  risquesGeorisques?: {
    rga?: any
    catnat?: any
    cavites?: any
    icpe?: any
    sis?: any
    mvt?: any
    old?: any
    papi?: any
    ppr?: any
    tri?: any
    triZonage?: any
    azi?: any
    zonageSismique?: any
  }
}
```

---

## 10. Domaine ENR / ZAER

### Responsabilité
Détecter si le site se trouve dans une Zone d'Accélération des Énergies Renouvelables (ZAER) ou dans une zone d'interdiction au titre de la loi APER, et calculer le critère algorithmique correspondant.

### APIs utilisées

Deux couches distinctes du même WFS Géoplateforme, interrogées en parallèle avec le même filtre.

| API | Source | Données récupérées |
|-----|--------|-------------------|
| **ZAER WFS** | `data.geopf.fr/wfs`, typename `zaer:zaer` | Zones d'accélération intersectant le site (filière, détail filière, nom) |
| **Interdictions APER (OFB)** | `data.geopf.fr/wfs`, typename `OFB_INTERDICTION-ZAER-SAUF-TOITURE:zones_exclues_aires_acceleration_sauf_toiture` | Zones d'interdiction intersectant le site (code, nom, type de zonage support, régime) |

### Règles de gestion

**Requête WFS** :
- Service WFS 2.0.0, filtre CQL `INTERSECTS(geom, <géométrie_site>)` (polygone ou point) sur les deux couches
- Zones d'accélération : `nom`, `filiere`, `detail_filiere1`, `detail_filiere2`, `detail_filiere3` (les 3 niveaux hiérarchiques sont coalescés en un seul `detailFiliere`, niveaux non vides joints par ` / `), dédupliqué par `filiere|detailFiliere|nom`
- Interdictions : `code`, `nom_zone`, `type_zone`, `zonage`, dédupliqué par `code|nomZone|zonage`
- La couche `zaer:zaer` ne porte **pas** de champ `zonage` : les deux régimes vivent dans des couches séparées
- Un échec de l'une des deux couches fait échouer tout l'enrichissement ENR (source échouée, champ manquant `zaer`) : sans la couche d'interdiction, un site interdit d'EnR serait annoncé « non exclu » et regagnerait le bonus photovoltaïque

**Canal d'acquisition** : la donnée OFB existe aussi en téléchargement (GeoPackage IGN `ENR_1-0_OFB-INTERDICTION-ZAER-SAUF-TOITURE_GPKG_WGS84G_FRA_<millésime>`, ~200 Mo). Contenu vérifié identique au WFS — nous interrogeons le **WFS à la volée**, le fichier n'est ni commité ni importé en base. Motifs et conditions de bascule vers un import local : [ADR-0035](adr/0035-zone-exclusion-enr-quatrieme-valeur-zaer.md).

**Couverture** : la couche agrège des zonages de protection issus de l'INPN (réalisation 05/2023), pas les délibérations communales, et plusieurs zonages prévus par la loi n'ont pas pu y être intégrés (sites classés, bande littorale, forêts de protection…). `enZoneExclusion: false` signifie « aucune interdiction connue de cette couche », pas « implantation autorisée ».

**Régimes d'interdiction** : la couche OFB en mélange deux, discriminés par le champ `zonage` :
- « Interdiction ZAER (loi APER) toutes ENR sauf toiture » → le photovoltaïque au sol est interdit, seul régime retenu
- « Interdiction ZAER (loi APER) éolien uniquement » → aucun usage de la matrice 30×7 ne porte l'éolien, régime ignoré

**Stratégie de géolocalisation** :
1. Si géométrie disponible → intersection par polygone (plus précis)
2. Sinon → intersection par point (coordonnées centroïde)

**Calcul du critère algorithmique** (`ZoneAccelerationEnr`) :
1. Si une interdiction « toutes ENR sauf toiture » intersecte le site → `EXCLUSION`, prioritaire sur toute zone d'accélération recouvrant le site
2. Si aucune zone ZAER → `NON`
3. Si zone ZAER avec `detailFiliere` contenant "OMBRIERE" (insensible à la casse) → `OUI_SOLAIRE_PV_OMBRIERE`
4. Sinon → `OUI`

### Champs enrichis

```typescript
{
  zaer?: {
    enZoneZaer: boolean        // true si au moins une zone d'accélération intersecte le site
    enZoneExclusion: boolean   // true si une interdiction "toutes ENR sauf toiture" intersecte le site
    nombreZones: number        // Nombre de zones d'accélération intersectées
    filieres: string[]         // Filières ENR uniques (ex: ["SOLAIRE_PV", "EOLIEN"])
    zones: Array<{
      nom: string | null       // Nom de la zone
      filiere: string          // Filière ENR
      detailFiliere: string | null  // Détail (ex: "SOLAIRE_PV_OMBRIERE")
    }>
  }
}
```

Le critère `zoneAccelerationEnr` (`"non"` | `"oui"` | `"oui-solaire-pv-ombriere"` | `"exclusion"`) est calculé à partir de ces données lors de l'évaluation de mutabilité.

---

## 11. Domaine CLIMAT / ICU

### Responsabilité
Indiquer l'exposition du site à un îlot de chaleur urbain. **Donnée informative** : restituée à l'utilisateur, jamais injectée dans le calcul de mutabilité ni dans la fiabilité ([ADR-0034](adr/0034-ilot-chaleur-urbain-donnee-informative.md)).

### Sources utilisées

| Source | Type | Données récupérées |
|--------|------|-------------------|
| **CSTB (SCO Sat4BDNB)** | Référentiel local (`raw_icu`) | Zones d'îlot de chaleur et intensité maximale absolue (`iuhi`, °C) sur environ 600 communes |

### Règles de gestion

1. **Prérequis** : coordonnées disponibles, sinon échec (champ manquant `ilotChaleurUrbain`)
2. **Zone la plus proche** : zone contenant le centroïde, ou la plus proche à moins de 150 m (`TOLERANCE_ZONE_ICU_M`)
3. **Seuil** : intensité `>= 5,5 °C` → `oui`, sinon `non` (`SEUIL_ILOT_CHALEUR_C`, choix produit : la documentation CSTB ne définit aucun palier)
4. **Aucune zone à proximité** : si la commune figure au périmètre d'étude → `non`, sinon `non-couvert` et intensité `null`. Les zones ne couvrent que l'enveloppe urbaine dense des communes étudiées : un site périphérique d'une commune étudiée est donc déclaré non concerné, pas non couvert ([ADR-0037](adr/0037-icu-couverture-commune-tolerance-bord.md))
5. **Lecture en échec** → `undefined`, source échouée

### Champs enrichis

```typescript
{
  ilotChaleurUrbain?: "oui" | "non" | "non-couvert"  // undefined = enrichissement en échec
  intensiteIlotChaleurC?: number | null              // °C, null si hors périmètre d'étude
}
```

---

## 12. Domaine QPV

### Responsabilité
Déterminer si le site est dans un quartier prioritaire de la politique de la ville ([ADR-0039](adr/0039-qpv-referentiel-local-centroide.md)). Critère scoré, poids 1.

### Sources utilisées

| Source | Type | Données récupérées |
|--------|------|-------------------|
| **ANCT** | Référentiel local (`raw_qpv`, import `pnpm db:qpv:import`) | Périmètres des quartiers prioritaires, millésime 2024 (1 584 quartiers, 834 communes) |

### Règles de gestion

1. **Prérequis** : coordonnées disponibles, sinon échec (champ manquant `siteEnQpv`)
2. **Test spatial** : `ST_Intersects` du **centroïde** du site contre les périmètres
3. **Dans un QPV** → `true` ; **hors de tout QPV** → `false`. C'est un succès de recherche : la source est « utilisée » et le critère compte dans la fiabilité
4. **Référentiel vide ou lecture en échec** → `undefined`, source échouée : on ne peut pas affirmer que le site est hors QPV
5. Un site multi-parcelle est testé sur son centroïde global : un grand site à cheval sur un périmètre, centre dehors, est classé hors QPV

Le millésime 2024 vient du GeoJSON ANCT : le WFS Géoplateforme sert la géographie 2015, abrogée, et l'API tabulaire ne descend pas sous la commune.

### Champs enrichis

```typescript
{
  siteEnQpv?: boolean  // undefined = référentiel illisible ou enrichissement antérieur à v1.14
}
```

---

## 13. Domaine SATURATION RÉSEAU EnR

### Responsabilité
Indiquer si le site est dans une zone de poste source saturée pour raccorder un projet de production d'énergie renouvelable ([ADR-0046](adr/0046-zones-contrainte-enr-fichier-commite.md)). Critère scoré, poids 1. Ne pas confondre avec `distanceRaccordementElectrique` (domaine Énergie), qui mesure l'éloignement du réseau.

### Sources utilisées

| Source | Type | Données récupérées |
|--------|------|-------------------|
| **Enedis / RTE** | Référentiel local (`raw_zones_contrainte_enr`, import `pnpm db:zones-contrainte-enr:import`) | Statut de la zone de poste source (très favorable, favorable, en tension, saturée, régie locale), environ 2 300 zones |

Pas d'API : le fichier Enedis est **téléchargé à la main** chaque mois (protection anti-robots), converti en GeoJSON compressé commité (`apps/api/src/scripts/data/zones-contrainte-enr.geojson.gz`, `pnpm data:zones-contrainte-enr:preparer`), puis réimporté. Une issue GitHub mensuelle sert de rappel.

### Règles de gestion

1. **Prérequis** : coordonnées disponibles, sinon échec (champ manquant `saturationReseauEnr`)
2. **Test spatial** : `ST_Intersects` du centroïde contre les zones
3. **Statut `SATUREE`** → `true`. Tous les autres statuts → `false`, **`EN_TENSION` compris** (une zone en tension reste raccordable)
4. **Hors zone, statut `ELD` (régie locale de distribution) ou référentiel vide** → `undefined`, source échouée : Enedis ne se prononce pas, un « Non » serait affirmé sans fondement
5. Données indicatives, sans valeur contractuelle

### Champs enrichis

```typescript
{
  saturationReseauEnr?: boolean  // undefined = hors périmètre Enedis ou enrichissement antérieur à v1.15
}
```

---

## 14. Domaine ZAE

### Responsabilité
Déterminer si le site est dans une zone d'activité économique ([ADR-0049](adr/0049-zae-fusac-referentiel-local.md)). Critère scoré, poids 1.

### Sources utilisées

| Source | Type | Données récupérées |
|--------|------|-------------------|
| **Cerema, Fusac** | Référentiel local (`raw_zae`, import `pnpm db:zae:import`) | Sites d'activité de type « zone d'activité économique » en activité, millésime 2025 (environ 45 000 sites) |

Pas d'API : le GeoPackage Fusac (~10 Go décompressé) est **téléchargé à la main** à chaque millésime, réduit en GeoJSON compressé commité (`apps/api/src/scripts/data/zae-fusac.geojson.gz`, `pnpm data:zae:preparer`, `ogr2ogr` requis), puis réimporté.

### Règles de gestion

1. **Prérequis** : coordonnées disponibles, sinon échec (champ manquant `siteEnZae`)
2. **Outre-mer** (code INSEE `97*`) : Fusac n'y est pas importé → `undefined`, source échouée
3. **Test spatial** : `ST_Intersects` du centroïde contre les zones. Dedans → `true`, dehors → `false` (succès de recherche)
4. **Référentiel vide ou lecture en échec** → `undefined`, source échouée
5. Fusac n'est pas un zonage réglementaire : plus de la moitié des zones viennent d'OpenStreetMap. Un site dont le centre est hors zone mais qui en recouvre une partie est classé hors zone

### Champs enrichis

```typescript
{
  siteEnZae?: boolean  // undefined = référentiel illisible, outre-mer ou enrichissement antérieur à v1.18
}
```

---

## 15. Domaine PROPRIÉTÉ

### Responsabilité
Présumer le type de propriétaire du site pour présélectionner le critère saisi « Type de propriétaire » ([ADR-0063](adr/0063-type-proprietaire-presume-fichier-dgfip.md)). Donnée **non notée** : seule la réponse de l'utilisateur entre dans le calcul.

### Sources utilisées

| Source | Type | Données récupérées |
|--------|------|-------------------|
| **DGFiP, fichiers des parcelles des personnes morales** | Référentiel local (`raw_parcelles_personnes_morales`, import `pnpm db:parcelles-personnes-morales:import`) | Catégorie du propriétaire de chaque parcelle détenue par une personne morale, situation au 1er janvier |

Pas d'API : les trois archives de la DGFiP (~420 Mo, ~4 Go décompressés) sont **téléchargées à la main** une fois par an, réduites en un fichier compressé commité de 13 Mo (`apps/api/src/scripts/data/parcelles-personnes-morales.txt.gz`, `pnpm data:parcelles-personnes-morales:preparer`, `unzip` requis), puis réimportées. Ni la dénomination ni le SIREN des propriétaires ne sont conservés.

### Règles de gestion

1. **Prérequis** : identifiants de parcelle exploitables (13 ou 14 caractères), sinon échec (champ manquant `typeProprietairePresume`). Aucune coordonnée n'est nécessaire
2. **Recherche par identifiant** : la ligne de la commune (5 premiers caractères, code d'arrondissement à Paris, Lyon et Marseille) est décodée, puis la parcelle y est cherchée
3. **Catégorie de la parcelle**, fixée à la préparation du fichier (`ProprietaireCalculator`) : public (État, collectivités, établissements publics dont les offices publics de l'habitat, formes juridiques 4xxx et 7xxx), privé, société HLM, société d'économie mixte, copropriété ou bien non délimité, plusieurs catégories. Seuls les titulaires d'un droit de propriété comptent
4. **Type proposé** : public → `public` ; privé et société HLM → `prive` ; société d'économie mixte et plusieurs catégories → `mixte` ; copropriété et bien non délimité → `copro-indivision`
5. **Parcelle absente du fichier** → `null` : aucune personne morale n'en est propriétaire, le plus souvent un particulier. Aucun « privé » n'en est déduit
6. **Site multi-parcelle** : un type si toutes les parcelles concordent, `mixte` sinon, `null` dès qu'une parcelle est absente
7. **Référentiel vide ou lecture en échec** → `undefined`, source échouée

### Champs enrichis

```typescript
{
  typeProprietairePresume?: TypeProprietaire | null  // null = aucune personne morale connue ; undefined = référentiel indisponible
}
```

---

## Constantes Globales

### Cache
```typescript
ENRICHISSEMENT_CACHE_TTL_HOURS = 24  // 24 heures
```

### Transport
```typescript
SEUIL_CENTRE_VILLE_M = 1000              // 1 km (mairie)
RAYON_RECHERCHE_AUTOROUTE_M = 15000      // 15 km
RAYON_RECHERCHE_TRANSPORT_M = 2000       // 2 km
SEUILS_TRANSPORT_COMMUN = {
  PROCHE: 500,   // < 500m : très bien desservi
  MOYEN: 1000    // 500m-1km : correctement desservi
}
```

### Urbanisme
```typescript
RAYON_RECHERCHE_COMMERCES_M = 500  // 500m (distance de marche)
```

### Pollution
```typescript
RAYON_ICPE_RISQUE_METRES = 250     // Rayon ICPE du risque technologique (ADR-0059)
RAYON_ICPE_POLLUTION_METRES = 100  // Rayon ICPE de la pré-sélection pollution (ADR-0059)
// Seuil pollution CASIAS : GEORISQUES_RAYONS_DEFAUT.CASIAS (100 m, ADR-0056)
```

### GeoRisques
```typescript
GEORISQUES_RAYONS_DEFAUT = {
  RGA: 0,              // Recherche par point
  CATNAT: 1000,        // 1 km
  TRI_ZONAGE: 0,       // Recherche par point
  MVT: 1000,           // 1 km
  ZONAGE_SISMIQUE: 0,  // Recherche par point
  CAVITES: 1000,       // 1 km
  OLD: 0,              // Recherche par point
  SIS: 1000,           // 1 km (max 10 km autorisé API)
  CASIAS: 100,         // 100 m : seuil de signalement pollution (ADR-0056)
  ICPE: 1000,          // 1 km (max 10 km autorisé API)
  AZI: 1000,           // 1 km (max 10 km autorisé API)
  PAPI: 1000,          // 1 km (max 10 km autorisé API)
  PPR: 0               // Recherche par point
}
```

---

## Résumé des Sources de Données

### APIs externes

Une dizaine d'APIs externes distinctes sont interrogées (GéoRisques compte pour 1 API mais
expose 16 endpoints, appelés séparément).

| Domaine | API(s) externe(s) |
|---------|-------------------|
| Cadastre | IGN Cadastre, BDNB |
| Énergie | Enedis |
| Transport | API Service Public, IGN WFS, IGN Itinéraire |
| Urbanisme | *(aucune : LOVAC, zonage ABC et BPE sont des référentiels locaux)* |
| Climat, QPV, saturation EnR, ZAE, Propriété | *(aucune : référentiels locaux)* |
| Zonages | API Carto Nature, API Carto GPU |
| ENR | ZAER WFS Géoplateforme |
| Risques, pollution | GéoRisques (1 API, 16 endpoints) |

### Bases Locales (12)

| Domaine | Table | Données | Type |
|---------|-------|---------|------|
| Transport | raw_transport_stops | Arrêts de transport (data.gouv) | PostGIS (spatial) |
| Transport | raw_ite_fret | Installations terminales embranchées fret (Cerema) | PostGIS (spatial) |
| Urbanisme | raw_bpe | Base Permanente Équipements INSEE | PostGIS (spatial) |
| Pollution | raw_ademe_sites_pollues | Sites pollués ADEME (BASOL) | PostGIS (spatial) |
| Urbanisme | raw_lovac | Logements vacants LOVAC par commune | Table de correspondance (code INSEE) |
| Urbanisme | raw_zonage_abc | Zonage ABC du logement par commune | Table de correspondance (code INSEE) |
| Climat | raw_icu | Îlots de chaleur urbain (CSTB) | PostGIS (spatial) |
| Énergie | raw_reseaux_chaleur | Tracés des réseaux de chaleur (France Chaleur Urbaine) | PostGIS (spatial) |
| QPV | raw_qpv | Quartiers prioritaires de la politique de la ville (ANCT) | PostGIS (spatial) |
| Saturation réseau EnR | raw_zones_contrainte_enr | Zones de contrainte réseau pour les projets EnR (Enedis/RTE) | PostGIS (spatial) |
| ZAE | raw_zae | Zones d'activité économique (Cerema, Fusac) | PostGIS (spatial) |
| Propriété | raw_parcelles_personnes_morales | Catégorie de propriétaire des parcelles des personnes morales (DGFiP) | Table de correspondance (commune, parcelles encodées) |
| **TOTAL** | | | **12** |

Chaque table est enregistrée dans `IMPORT_DATASETS` (`donnees-externes/imports.registry.ts`) : le `postdeploy` importe celles qui sont vides (ADR-0050). Un test (`docs-enrichissement.spec.ts`) vérifie que ce tableau et ce décompte restent alignés sur le registre.

---

## Performance

### Temps de réponse

- **Cache hit** : < 50ms (lecture PostgreSQL)
- **Cache miss** : 2-5 secondes (dépend des APIs externes)
- **Parallélisation** : domaines exécutés **séquentiellement** ; parallélisation
  (`Promise.allSettled`) uniquement **intra-domaine** (GéoRisques 13 APIs, Risques naturels 6,
  Pollution 4, Zonages 3, Risques techno 2)

### Stratégie de résilience

1. **Promise.allSettled** : Échec d'une source n'affecte pas les autres
2. **Statut PARTIEL** : Résultats retournés même si certaines sources échouent
3. **Logging non-bloquant** : Sauvegarde en base asynchrone (fire-and-forget)
4. **Traçabilité complète** : `sourcesUtilisees`, `sourcesEchouees`, `champsManquants`

---

## DTO de sortie

```typescript
{
  // === CADASTRE ===
  identifiantParcelle: string
  codeInsee: string
  commune: string
  surfaceSite: number
  surfaceBati?: number
  coordonnees?: { latitude: number, longitude: number }
  geometrie?: GeometrieParcelle

  // === CADASTRE — Multi-parcelle ===
  identifiantsParcelles?: string[]      // Présent si multi-parcelle
  nombreParcelles?: number              // Présent si multi-parcelle
  parcellePredominante?: string         // Parcelle avec la plus grande surface
  communePredominante?: string          // Commune prédominante
  geometrieSite?: GeometrieParcelle     // Géométrie union

  // === ÉNERGIE ===
  distanceRaccordementElectrique: number

  // === TRANSPORT ===
  siteEnCentreVille: boolean
  distanceAutoroute: number
  distanceTransportCommun: number | null

  distanceReseauChaleur?: number | null // Distance en mètres au réseau de chaleur, null si non exploitable

  // === TRANSPORT (suite) ===
  distanceIte?: DistanceIte             // "moins-1km-bon-etat" | "moins-1km-mauvais-etat" | "plus-1km"
  distanceIteMetres?: number            // Distance réelle en mètres à l'ITE la plus proche

  // === URBANISME ===
  tauxLogementsVacants: number
  zonageAbcLogement?: ZonageAbcLogement // "abis" | "a" | "b1" | "b2" | "c"
  proximiteCommercesServices: boolean

  // === RISQUES NATURELS (3 critères indépendants) ===
  risqueRetraitGonflementArgile?: "aucun" | "faible-ou-moyen" | "fort"
  risqueCavitesSouterraines?: "non" | "oui"
  risqueInondation?: "non" | "oui"

  // === RISQUES TECHNOLOGIQUES ===
  presenceRisquesTechnologiques: boolean

  // === POLLUTION ===
  siteReferencePollue: boolean

  // === PROPRIÉTÉ (non noté, présélectionne typeProprietaire) ===
  typeProprietairePresume?: TypeProprietaire | null  // null = aucune personne morale connue

  // === ZONAGES ===
  zonageEnvironnemental?: string
  zonagePatrimonial?: string
  zonageReglementaire?: string
  trameVerteEtBleue?: string            // NON enrichi ici : champ complémentaire manuel (saisi en évaluation), simple passe-plat, undefined à l'enrichissement

  // === ENR / ZAER ===
  zaer?: ZaerEnrichissement             // Données ZAER détaillées
  zoneAccelerationEnr?: string          // Critère calculé : "non" | "oui" | "oui-solaire-pv-ombriere" | "exclusion"

  // === QPV, SATURATION RÉSEAU EnR, ZAE (booléens, undefined = donnée indisponible) ===
  siteEnQpv?: boolean                   // Centroïde dans un quartier prioritaire
  saturationReseauEnr?: boolean         // Zone de poste source saturée (statut SATUREE uniquement)
  siteEnZae?: boolean                   // Centroïde dans une zone d'activité économique

  // === CLIMAT / ICU (informatif, hors algorithme) ===
  ilotChaleurUrbain?: "oui" | "non" | "non-couvert"
  intensiteIlotChaleurC?: number | null // °C, null si hors périmètre d'étude

  // === DIAGNOSTIC ZONAGES (dev/staging uniquement, absent en production) ===
  diagnosticZonages?: DiagnosticZonages // Données brutes des APIs de zonage

  // === GEORISQUES BRUT (deprecated, à supprimer) ===
  risquesGeorisques?: any               // Données brutes pour intégrateurs avancés

  // === MÉTADONNÉES ===
  sourcesUtilisees: string[]
  champsManquants: string[]
  sourcesEchouees: string[]
}
```

> **Note** : le DTO d'enrichissement ne contient **pas** de champ `fiabilite`. L'indice de
> fiabilité (0-10) est calculé plus tard, lors de l'évaluation de mutabilité, pas à
> l'enrichissement. Source de vérité : `EnrichissementOutputDto` dans
> `packages/shared-types/src/enrichissement/dto/enrichissement-output.dto.ts`.

---

## Notes Techniques

### Coordonnées

- **Système de référence** : WGS84 (latitude/longitude)
- **Format interne France** : Lambert 93 (EPSG:2154) pour calculs PostGIS
- **Conversion automatique** : Gérée par PostGIS `ST_Transform`

### Calcul de distances

- **Méthode** : Formule de Haversine (distance à vol d'oiseau)
- **Précision** : ~10m pour distances < 100km
- **Unité** : Mètres (arrondis)

### Identifiants cadastraux

- **Format standard** : 14 caractères (ex: `25056000HZ0346`), code INSEE sur les 5 premiers, outre-mer compris
- **Padding section** : Section paddée avec `0` si < 2 caractères
- **Corse et outre-mer** : même format, `2A` / `2B` en Corse ; règle et couverture par territoire dans « Format de l'identifiant parcellaire » (domaine Cadastre)

### Gestion secrets

- **Données secrétisées INSEE** : Détectées via valeurs `-1` ou `0` incohérentes
- **Stratégie** : Marquage champ manquant, pas d'estimation

---

## Annexe : Correspondance Excel → API

| Critère Excel | Domaine | Champ API | APIs utilisées |
|---------------|---------|-----------|----------------|
| Surface du site | Cadastre | `surfaceSite` | IGN Cadastre |
| Surface bâtie | Cadastre | `surfaceBati` | BDNB |
| Localisation centre-ville | Transport | `siteEnCentreVille` | Service Public |
| Distance autoroute | Transport | `distanceAutoroute` | IGN WFS |
| Distance transport commun | Transport | `distanceTransportCommun` | data.gouv transport |
| Distance raccordement élec | Énergie | `distanceRaccordementElectrique` | Enedis |
| Commerces/services proximité | Urbanisme | `proximiteCommercesServices` | BPE (local) |
| Taux logements vacants | Urbanisme | `tauxLogementsVacants` | LOVAC (local) |
| Zonage ABC logement | Urbanisme | `zonageAbcLogement` | Zonage ABC (local) |
| Risque RGA | Risques Naturels | `risqueRetraitGonflementArgile` | GeoRisques RGA |
| Risque cavités | Risques Naturels | `risqueCavitesSouterraines` | GeoRisques Cavités |
| Risque inondation | Risques Naturels | `risqueInondation` | GeoRisques TRI + AZI + PAPI + PPR inondation |
| Risques technologiques | Risques Techno | `presenceRisquesTechnologiques` | GeoRisques SIS + ICPE |
| Site pollué | Pollution | `siteReferencePollue` | ADEME + SIS + ICPE + CASIAS |
| Type de propriétaire (présélection) | Propriété | `typeProprietairePresume` | Parcelles des personnes morales DGFiP (local) |
| Zonage environnemental | Zonages | `zonageEnvironnemental` | API Carto Nature |
| Zonage patrimonial | Zonages | `zonagePatrimonial` | API Carto GPU |
| Zonage PLU | Zonages | `zonageReglementaire` | API Carto GPU |
| Zone ZAER | ENR | `zaer` / `zoneAccelerationEnr` | ZAER WFS Géoplateforme |
| Distance ITE fret | Transport | `distanceIte` | ITE 3000 (local) |
| Distance réseau de chaleur | Énergie | `distanceReseauChaleur` | Réseaux de chaleur (local) |
| Quartier prioritaire (QPV) | QPV | `siteEnQpv` | QPV ANCT (local) |
| Saturation réseau EnR | Saturation réseau EnR | `saturationReseauEnr` | Zones de contrainte Enedis/RTE (local) |
| Zone d'activité économique | ZAE | `siteEnZae` | Fusac Cerema (local) |
| Îlot de chaleur urbain *(informatif, hors algorithme)* | Climat / ICU | `ilotChaleurUrbain` | ICU CSTB (local) |

---

## Annexe : Référence Rapide des APIs Externes

> **Note** : le code de chaque client est dans `apps/api/src/enrichissement/adapters/<api>/` ; les champs récupérés et leur traitement sont décrits dans [sources-donnees-externes.md](sources-donnees-externes.md).

### IGN Cadastre
- **URL** : `https://apicarto.ign.fr/api/cadastre`
- **Utilisation** : Géométrie, surface, commune
- **Documentation** : https://apicarto.ign.fr/api/doc/cadastre
- **Adapter** : `apps/api/src/enrichissement/adapters/cadastre/`

### BDNB (Base Données Nationale Bâtiment)
- **URL** : `https://api.bdnb.io/v1/bdnb`
- **Utilisation** : Surface bâtie
- **Documentation** : https://api-portail.bdnb.io/
- **Adapter** : `apps/api/src/enrichissement/adapters/bdnb/`
- **Limites** : 10 000 appels par mois et par IP sortante (429 « Quota exceeded » au-delà, remise à zéro à date fixe lisible dans l'en-tête `x-quota-reset`) et 120 requêtes par minute ; l'API plafonne chaque réponse à 10 lignes. L'adapter limite son débit à 100 requêtes par minute, réessaie sur 429, 5xx et timeout, et suspend ses appels 15 minutes quand le quota est épuisé
- **Cache** : `cache_bdnb_parcelles` (30 jours par parcelle, table hors référentiels `raw_*`), géré par `SurfaceBatieService` ; voir ADR-0052. Pour forcer un recalcul, vieillir `date_recuperation` plutôt que supprimer les lignes

### Enedis Open Data
- **URL** : `https://data.enedis.fr/api`
- **Utilisation** : Distance raccordement électrique (postes HTA, lignes BT)
- **Documentation** : https://data.enedis.fr/
- **Adapter** : `apps/api/src/enrichissement/adapters/enedis/`

### GeoRisques (16 endpoints, 14 sources)
- **URL** : `https://georisques.gouv.fr/api`
- **Utilisation** : Risques naturels/technologiques (RGA, SIS, ICPE, Cavités, CATNAT, MVT, OLD, PAPI, PPR, TRI, AZI, Zonage Sismique) et détection de pollution (CASIAS, hors des 13 APIs restituées brutes aux intégrateurs)
- **Particularités** : la source PPR interroge trois routes, une par famille de plan (ADR-0060) ; `/old` répond 404 quand le point n'est soumis à aucune obligation
- **Documentation** : https://georisques.gouv.fr/doc-api
- **Adapter** : `apps/api/src/enrichissement/adapters/georisques/`

### API Carto (Nature, GPU)
- **URL** : `https://apicarto.ign.fr/api`
- **Utilisation** : Zonages environnementaux (Natura 2000, ZNIEFF, parcs naturels régionaux, réserves naturelles) et patrimoniaux (Monuments Historiques, Sites Classés)
- **Documentation** : https://apicarto.ign.fr/api/doc
- **Adapters** :
  - `apps/api/src/enrichissement/adapters/api-carto/nature/`
  - `apps/api/src/enrichissement/adapters/api-carto/gpu/`

### data.gouv.fr (Zonage ABC, Transport, LOVAC)
- **URL** : `https://www.data.gouv.fr` (téléchargement de fichiers uniquement, à l'import)
- **Utilisation** : zonage ABC logement, arrêts de transport, logements vacants LOVAC — **tous en référentiel local**, plus aucun appel à l'exécution
- **Documentation** : https://www.data.gouv.fr/fr/doc/api
- **Repositories** :
  - `apps/api/src/enrichissement/repositories/transport-stops.repository.ts` (données locales)
  - `apps/api/src/enrichissement/repositories/lovac.repository.ts` (référentiel local `raw_lovac`, import `pnpm db:lovac:import`)
  - `apps/api/src/enrichissement/repositories/zonage-abc.repository.ts` (référentiel local `raw_zonage_abc`, import `pnpm db:zonage-abc:import`)

### API Service Public
- **URL** : `https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1`
- **Utilisation** : Coordonnées de la mairie principale (centre-ville), une requête par commune filtrée sur le type `mairie`
- **Documentation** : https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/console (langage de requête : https://help.opendatasoft.com/apis/ods-explore-v2/)
- **Limite** : 500 000 appels par jour (en-têtes `X-RateLimit-*`)
- **Adapter** : `apps/api/src/enrichissement/adapters/service-public/`

### IGN WFS (Voies de circulation)
- **URL** : `https://data.geopf.fr/wfs`
- **Utilisation** : Voies de grande circulation (autoroutes)
- **Documentation** : https://geoservices.ign.fr/documentation/services/api-et-services-ogc/wfs
- **Adapter** : `apps/api/src/enrichissement/adapters/ign-wfs/`

### IGN Itinéraire (distance routière)
- **URL** : `https://data.geopf.fr/navigation`
- **Utilisation** : Distance par la route jusqu'à l'entrée d'autoroute la plus proche (ADR-0047)
- **Limite** : ~10 requêtes/s par IP, d'où au plus 4 itinéraires par site
- **Adapter** : `apps/api/src/enrichissement/adapters/ign-itineraire/`

### Référentiels locaux importés depuis des fichiers (QPV, ZAE, zones de contrainte EnR, ICU)
- **Utilisation** : plus aucun appel externe à l'exécution ; test spatial du centroïde en base PostGIS
- **Repositories** :
  - `apps/api/src/enrichissement/repositories/qpv.repository.ts` (`raw_qpv`, import `pnpm db:qpv:import`)
  - `apps/api/src/enrichissement/repositories/zones-contrainte-enr.repository.ts` (`raw_zones_contrainte_enr`, import `pnpm db:zones-contrainte-enr:import`)
  - `apps/api/src/enrichissement/repositories/zae.repository.ts` (`raw_zae`, import `pnpm db:zae:import`)
  - `apps/api/src/enrichissement/repositories/icu.repository.ts` (`raw_icu`, import `pnpm db:icu:import`)
  - `apps/api/src/enrichissement/repositories/parcelles-personnes-morales.repository.ts` (`raw_parcelles_personnes_morales`, import `pnpm db:parcelles-personnes-morales:import`) : recherche par identifiant de parcelle, sans test spatial

### ZAER WFS (Zones d'Accélération des Énergies Renouvelables)
- **URL** : `https://data.geopf.fr/wfs` (typename `zaer:zaer`)
- **Utilisation** : Détection des zones ZAER par intersection géométrique
- **Protocole** : WFS 2.0.0 avec filtre CQL `INTERSECTS`
- **Adapter** : `apps/api/src/enrichissement/adapters/zaer-wfs/`

---

**Version** : 2.2
**Dernière mise à jour** : 2026-10-13
**Projet** : Mutafriches - Beta.gouv / ADEME
