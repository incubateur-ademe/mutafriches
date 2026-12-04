# Patterns d'évaluation de mutabilité

> Guide pour comprendre et modifier le module d'évaluation, l'algorithme de scoring et le calcul de fiabilité.

## Architecture du module

```
apps/api/src/evaluation/
├── dto/
│   ├── input/
│   │   ├── calculer-mutabilite.dto.ts       # Entrée : données enrichies + complémentaires
│   │   └── donnees-complementaires.dto.ts   # 9 champs saisis + raccordementEau dérivé (surface bâtie)
│   └── output/
│       ├── evaluation.dto.ts                # Évaluation complète (GET /evaluation/:id)
│       ├── metadata.dto.ts                  # Enums et versions (GET /evaluation/metadata)
│       └── mutabilite.dto.ts                # Résultats de calcul (POST /evaluation/calculer)
├── entities/
│   ├── site.entity.ts                       # Objet métier central (32 critères)
│   └── evaluation.entity.ts                 # Évaluation persistée (snapshots + résultats)
├── repositories/
│   └── evaluation.repository.ts             # Persistance + cache (Drizzle ORM)
├── services/
│   ├── algorithme/
│   │   ├── algorithme.config.ts             # Matrice 32×7 (critères × usages)
│   │   ├── algorithme.constants.ts          # Seuils, poids, niveaux
│   │   ├── algorithme.types.ts              # Types internes algorithme
│   │   ├── fiabilite.calculator.ts          # Calcul fiabilité (0-10)
│   │   └── fiabilite.calculator.spec.ts
│   ├── calcul.service.ts                    # Calcul des scores par usage
│   ├── orchestrateur.service.ts             # Orchestrateur principal
│   └── orchestrateur.service.spec.ts
├── utils/
│   ├── cache-validator.ts                   # Validation du cache 24h
│   └── cache-validator.spec.ts
├── __test-helpers__/                        # Fixtures et builders de test
├── evaluation.controller.ts
├── evaluation.controller.spec.ts
└── evaluation.module.ts
```

---

## Flux d'orchestration

### Parcours principal : `POST /evaluation/calculer`

```
Requête (donneesEnrichies + donneesComplementaires)
  │
  ▼
OrchestrateurService.calculerMutabilite()
  │
  ├─ 1. Vérifier le cache (24h, mêmes données complémentaires)
  │     → Si cache valide : retourner le résultat en cache
  │
  ├─ 2. Créer le Site
  │     → Site.fromEnrichissement(données, complémentaires)
  │     → ou Site.fromInput(données) si mode sansEnrichissement
  │
  ├─ 3. Calculer la mutabilité
  │     → CalculService.calculer(site, options)
  │       → Pour chaque usage (7) : calculerScorePourUsage()
  │       → FiabiliteCalculator.calculer(critères)
  │
  ├─ 4. Persister l'évaluation
  │     → EvaluationRepository.save(evaluation)
  │     → AttributaireService.rafraichirEnArrierePlan (table attributaire, non bloquant, ADR-0053)
  │
  └─ 5. Retourner MutabiliteOutputDto
        → { fiabilite, resultats[], evaluationId }
```

### Modes de calcul

| Mode | Query param | Description |
|------|-------------|-------------|
| Standard | — | Enrichissement + calcul + cache |
| Détaillé | `modeDetaille=true` | Inclut avantages/contraintes/détails par critère |
| Sans enrichissement | `sansEnrichissement=true` | Utilise les données en entrée directement |

---

## Algorithme de scoring

### Matrice 32 critères × 7 usages

L'algorithme évalue 32 critères pour chacun des 7 usages possibles d'une friche.

#### Les 7 usages

Libellés : `USAGE_LABELS` (`packages/shared-types`), seule nomenclature à employer dans l'UI,
la doc et Metabase ; la clé technique reste celle de l'API et de l'export CNIG.

1. Habitat & commerce de proximité (`residentiel`)
2. Équipement public (`equipements`)
3. Équipement culturel & touristique (`culture`)
4. Locaux d'activité (`tertiaire`)
5. Industrie (`industrie`)
6. Espace renaturé (`renaturation`)
7. Centrale photovoltaïque au sol (`photovoltaique`)

#### Niveaux d'impact (ScoreImpact)

```typescript
TRES_NEGATIF = -2
NEGATIF      = -1
NEUTRE       = 0.5    // Compte dans avantages ET contraintes
POSITIF      = 1
TRES_POSITIF = 2
```

#### Les 32 critères (22 enrichis + 10 complémentaires)

> Source de vérité : `POIDS_CRITERES` dans `algorithme.config.ts` (les poids ne changent
> pas avec la dérivation). `raccordementEau` reste structurellement dans
> `DonneesComplementairesInputDto` (et donc dans le snapshot de cache) mais sa valeur est
> désormais **dérivée automatiquement** de `surfaceBati`, plus saisie par l'utilisateur.

**Enrichis automatiquement** (poids total : 22.5) :

| Critère | Poids | Type |
|---------|-------|------|
| `surfaceSite` | 2 | Numérique (4 seuils) |
| `surfaceBati` | 2 | Numérique (3 seuils) |
| `siteEnCentreVille` | 1 | Booléen |
| `distanceAutoroute` | 0.5 | Numérique (4 seuils en km ; DTO en m, par la route, nullable — ADR-0047) |
| `distanceTransportCommun` | 1 | Numérique (2 seuils : <500m / >=500m) |
| `proximiteCommercesServices` | 1 | Booléen |
| `distanceRaccordementElectrique` | 1 | Numérique (3 seuils en km ; DTO en m, nullable) |
| `distanceReseauChaleur` | 1 | Numérique (2 seuils en m : <500 / >=500) |
| `tauxLogementsVacants` | 1 | Numérique (4 seuils) |
| `risqueRetraitGonflementArgile` | 0.5 | Enum (3 valeurs) |
| `risqueCavitesSouterraines` | 0.5 | Enum (2 valeurs) |
| `risqueInondation` | 1 | Enum (2 valeurs) |
| `presenceRisquesTechnologiques` | 1 | Booléen |
| `zonageReglementaire` | 2 | Enum (11 sous-zones) |
| `zonageEnvironnemental` | 1 | Enum (5 valeurs) |
| `zonagePatrimonial` | 1 | Enum (3 valeurs) |
| `zoneAccelerationEnr` | 1 | Enum (4 valeurs, dont zone d'exclusion APER) |
| `zonageAbcLogement` | 0.5 | Enum (A / Abis / B1 / B2 / C) |
| `siteEnQpv` | 1 | Booléen (test spatial du centroïde, ADR-0039) |
| `saturationReseauEnr` | 1 | Booléen (zone saturée Enedis/RTE, test spatial du centroïde, ADR-0046) |
| `siteEnZae` | 1 | Booléen (zone d'activité économique Fusac/Cerema, test spatial du centroïde, ADR-0049) |
| `distanceIte` | 0.5 | Enum (<1km bon état / <1km mauvais état / >1km) |

> **Unité des distances** (v1.10) : `distanceAutoroute` et `distanceRaccordementElectrique` sont enrichis en **mètres** (IGN WFS, Enedis) et stockés ainsi dans le DTO/Site ; `extraireCriteres` les convertit en **km** via `metresVersKm` avant scoring (la matrice reste en km, source de vérité Excel). `distanceTransportCommun` et `distanceReseauChaleur` sont en mètres des deux côtés (pas de conversion). Cf. ADR-0027.

> **Distances nulles ramenées à une tranche** : trois critères de distance valent `null` quand
> la recherche a abouti sans résultat, et `extraireCriteres` les ramène à une valeur de tranche
> plutôt que de laisser le critère être ignoré. `distanceRaccordementElectrique` → 5 000 m
> (tranche « au-delà de 5 km ») quand Enedis ne trouve aucune infrastructure dans ses rayons ;
> `distanceAutoroute` → 50 000 m (tranche « au-delà de 5 km ») quand aucune entrée d'autoroute
> ou de voie express n'est à moins de 50 km (ADR-0047) ; `distanceReseauChaleur` → 500 m
> (cf. ci-dessous). Ne jamais faire remonter une distance
> sentinelle depuis un adapter : elle s'affiche telle quelle à l'utilisateur.

> **Distance nulle au réseau de chaleur** (v1.13) : `distanceReseauChaleur` vaut `null` quand aucune distance n'est exploitable (aucun réseau à proximité, ou réseau connu sans tracé). `extraireCriteres` la ramène au seuil de 500 m plutôt que de laisser le critère être ignoré — sinon un site sans réseau connu et un site simplement éloigné n'obtiennent pas le même indice. Cf. ADR-0036.

> **Zone d'activité économique** (v1.18, corrigé en v1.19) : `siteEnZae` vaut `true` si le centroïde est dans un site Fusac de type « zone d'activité économique » (en activité, hors outre-mer), `false` sinon, `undefined` si le référentiel est vide ou illisible (jamais de faux « non »). En zone : `industrie` et `tertiaire` TRES_POSITIF (`tertiaire` était POSITIF en v1.18), `residentiel` NEGATIF, autres NEUTRE. Hors zone : NEUTRE partout. Ignoré en `?versionAlgorithme=v1.17` et antérieures.

> **Locaux d'activité** (v1.17) : l'usage `tertiaire` est affiché « Locaux d'activité » (clé technique inchangée : API, CNIG, Metabase). Trois scores changent pour cet usage : `siteEnCentreVille` NEUTRE / hors centre POSITIF (avant : POSITIF / NEGATIF) ; `surfaceSite` < 15 000 m² POSITIF, ≥ 15 000 m² NEUTRE (avant : NEUTRE / NEGATIF) ; `proximiteCommercesServices` absent NEUTRE (avant : NEGATIF).

**Complémentaires manuels** (poids total : 11.5) :

| Critère | Poids | Type |
|---------|-------|------|
| `typeProprietaire` | 1 | Enum (5 valeurs dont NE_SAIT_PAS) |
| `raccordementEau` | 1 | Enum (Oui / Non) — dérivé de `surfaceBati`, plus saisi (ADR-0019) |
| `etatBatiInfrastructure` | 2 | Enum (7 valeurs) |
| `presencePollution` | 2 | Enum (6 valeurs) |
| `valeurArchitecturaleHistorique` | 1 | Enum (6 valeurs) |
| `qualitePaysage` | 1 | Enum (4 valeurs) |
| `qualiteVoieDesserte` | 0.5 | Enum (4 valeurs) |
| `trameVerteEtBleue` | 1 | Enum (5 valeurs) |
| `presenceEspecesProtegees` | 1 | Enum (Oui / Non / Ne sait pas) |
| `presenceZoneHumide` | 1 | Enum (Oui / Non / Ne sait pas) |

**Poids total : 34**

### Formule de calcul

Pour chaque usage, l'indice de mutabilité est calculé ainsi :

```
indiceMutabilite = (avantages / (avantages + contraintes)) × 100
```

Arrondi à 1 décimale.

#### Traitement spécial du score NEUTRE (0.5)

Le score NEUTRE est ajouté **simultanément** aux avantages ET aux contraintes. Cela reproduit le comportement du fichier Excel original et empêche la division par zéro :

```typescript
if (score === 0.5) {
  avantages += Math.abs(pointsPonderes);
  contraintes += Math.abs(pointsPonderes);
} else if (pointsPonderes > 0) {
  avantages += pointsPonderes;
} else {
  contraintes += Math.abs(pointsPonderes);
}
```

#### Critères ignorés

Un critère est **ignoré** (ne contribue ni aux avantages ni aux contraintes) si sa valeur est :
- `undefined` — donnée indisponible (erreur technique, API en panne)
- `null` — recherche effectuée mais aucun résultat trouvé
- `"ne-sait-pas"` — l'utilisateur a explicitement répondu "Je ne sais pas"

#### Niveaux de potentiel

| Indice | Potentiel |
|--------|-----------|
| >= 70% | Excellent |
| >= 60% | Très bon |
| >= 50% | Bon |
| >= 40% | Moyen |
| < 40% | Faible |
| usage exclu | Exclu (`POTENTIEL_EXCLU`) |

### Critères excluants (v1.16, ADR-0048)

`REGLES_EXCLUSION` (`algorithme.config.ts`) déclare des règles binaires **hors matrice** :
toutes les conditions d'une règle réunies → ses usages sont exclus. Évaluées dans
`CalculService.determinerCriteresExcluants()` sur les critères extraits (`extraireCriteres`),
donc après conversion d'unités et ramenage des `null`.

| Règle | Conditions (ET) | Usages exclus |
|-------|-----------------|---------------|
| `zone-exclusion-enr` | `zoneAccelerationEnr = exclusion` | `photovoltaique` |
| `zone-humide-et-especes-protegees` | `presenceZoneHumide = oui` + `presenceEspecesProtegees = oui` | `industrie`, `tertiaire` |

- **Contrat additif** : l'indice reste calculé et exposé. `UsageResultat` gagne `exclu`
  (toujours renseigné à partir de v1.16) et `criteresExcluants` (seulement si exclu).
  Ne jamais passer l'indice à `null` : Bénéfriches, les intégrateurs API et l'export CNIG
  le lisent comme un nombre.
- **Classement** : exclus relégués en fin de tableau, chaque groupe trié par indice décroissant.
  Le « meilleur usage » est donc toujours `rang === 1`, sauf si tout est exclu.
- **Versionnage** : les règles sont portées par `AlgorithmeConfig.reglesExclusion` dans le
  registre. Absentes avant v1.16 → aucune exclusion en `?versionAlgorithme=v1.15`.
- **Fiabilité, poids, matrice** : inchangés. `ne-sait-pas` ne déclenche jamais d'exclusion.
- **UI** : pas de pourcentage pour un exclu, pas de place au podium, critères marqués
  « Incompatible » dans le détail (niveau d'impact `bloquant`, `buildDetailUsage`).

---

## Calcul de fiabilité

### Sémantique `null` vs `undefined` vs `"ne-sait-pas"`

**Distinction critique** pour le calcul de fiabilité :

| Valeur | Signification | Fiabilité |
|--------|---------------|-----------|
| `null` | Recherche effectuée, aucun résultat | **Renseigné** (contribue) |
| `undefined` | Donnée indisponible (erreur technique) | **Non renseigné** |
| `"ne-sait-pas"` | L'utilisateur ne sait pas | **Non renseigné** |
| Toute autre valeur | Donnée présente | **Renseigné** (contribue) |

```typescript
// Un critère est "renseigné" s'il n'est ni undefined ni "ne-sait-pas"
// null EST considéré comme renseigné (la recherche a été faite)
private estRenseigne(valeur: unknown): boolean {
  return valeur !== undefined && valeur !== "ne-sait-pas";
}
```

### Formule

```
pourcentage = (poidsRenseignes / poidsTotal) × 100
note = pourcentage / 10                          // Ramené sur 10
noteArrondie = Math.round(note × 2) / 2          // Arrondi au 0.5
```

### Niveaux de fiabilité

| Note | Niveau |
|------|--------|
| >= 9 | Très fiable |
| >= 7 | Fiable |
| >= 5 | Moyennement fiable |
| >= 3 | Peu fiable |
| < 3 | Très peu fiable |

---

## Système de cache

### Règles de validité

- **TTL** : 24 heures
- **Clé** : `siteId` (identifiant cadastral)
- **Invalidation** : si les données complémentaires contiennent `"ne-sait-pas"` → pas de cache
- **Comparaison** : itération sur `CHAMPS_COMPLEMENTAIRES_REQUIS` (shared-types), pas d'énumération en dur

```typescript
// Les 9 champs comparés pour la validité du cache (cache-validator.ts)
typeProprietaire, etatBatiInfrastructure, presencePollution,
valeurArchitecturaleHistorique, qualitePaysage, qualiteVoieDesserte,
trameVerteEtBleue, presenceEspecesProtegees, presenceZoneHumide

// raccordementEau exclu : dérivé de surfaceBati, ignoré au scoring
```

Une comparaison écrite à la main avait fini par omettre `presenceEspecesProtegees` et
`presenceZoneHumide` : deux demandes aux scores différents partageaient alors un même
résultat en cache. L'itération sur la constante partagée ferme ce mode de panne.

### Logique

1. Si l'entrée contient `"ne-sait-pas"` → **pas de cache** (résultat partiel)
2. Si une évaluation en cache existe pour le même `siteId` + mêmes complémentaires + < 24h → **cache hit**
3. Sinon → **cache miss** → calcul complet

### Essai de rayon ICPE (hors production)

Un enrichissement marqué `rayonIcpeTest` (ADR-0059, `POST /enrichissement?rayonIcpe=`) est un
essai : en `staging` et en `development`, `calculerMutabilite` ne lit pas le cache, ne persiste
rien et répond sans `evaluationId`. En production le marqueur est ignoré.

---

## Entité Site

L'objet `Site` est le **conteneur central** qui traverse tout le pipeline :

```
Enrichissement → Site → Évaluation
```

### Méthodes factory

- `Site.fromEnrichissement(enrichissement, complémentaires?)` — construction à partir des données enrichies
- `Site.fromInput(input)` — construction directe (mode sansEnrichissement)

### Vérification de complétude

```typescript
// Vérifie l'identification du site et les 9 champs complémentaires requis
site.estComplete(): boolean

// Calcule le taux de complétude (0 à 1)
site.calculerTauxCompletude(): number
```

---

## Endpoints

| Méthode | Route | Guard | Description |
|---------|-------|-------|-------------|
| POST | `/evaluation/calculer` | IntegrateurOriginGuard | Calcul de mutabilité (cache + scoring) |
| GET | `/evaluation/metadata` | — | Enums, versions, options disponibles |
| GET | `/evaluation/:id` | — | Récupérer une évaluation complète |

La table attributaire (`GET /api/attributaire/sites`) relit les évaluations et recalcule leur
mutabilité avec la version courante ; elle se recalcule au déploiement après un changement de
version (`peupler-attributaire --si-necessaire`). Cf. `docs/table-attributaire.md`.

---

## Règles pour modifier l'algorithme

### Ajouter un critère

1. Ajouter le champ dans `Site` (`entities/site.entity.ts`)
2. Ajouter la ligne dans `MATRICE_SCORING` (`algorithme.config.ts`) avec les 7 scores
3. Ajouter le poids dans `POIDS_CRITERES` (`algorithme.config.ts`)
4. Ajouter l'extraction dans `CalculService.extraireCriteres()`
5. Ajouter la condition dans `FiabiliteCalculator` si c'est un critère complémentaire
6. Mettre à jour les types partagés dans `packages/shared-types/`
7. Mettre à jour les tests

### Modifier les seuils d'un critère numérique

Les critères numériques utilisent des fonctions de scoring dans `algorithme.config.ts` :

```typescript
// Exemple : surfaceSite, un ScoreParUsage par tranche (scores abrégés)
surfaceSite: (value: number): ScoreParUsage => {
  if (value < 10000) return { [UsageType.RESIDENTIEL]: ScoreImpact.POSITIF, ... };
  if (value < 15000) return { [UsageType.RESIDENTIEL]: ScoreImpact.NEGATIF, ... };
  if (value <= 50000) return { [UsageType.RESIDENTIEL]: ScoreImpact.NEGATIF, ... };
  return { [UsageType.RESIDENTIEL]: ScoreImpact.NEGATIF, ... };
},
```

Une borne modifiée doit aussi l'être dans les `tranches` du critère (`CRITERES` de
`matrice-scoring.doc.ts`), puis `pnpm docs:matrice:gen`.

Modifier uniquement les seuils dans la fonction. Ne pas changer la structure.

### Modifier les poids

Les poids sont dans `POIDS_CRITERES` (`algorithme.config.ts`). Le poids total (34) est recalculé automatiquement par le `FiabiliteCalculator`.

---

## Checklist de validation

### Algorithme

- [ ] Matrice 32×7 cohérente (chaque critère a un score pour chaque usage)
- [ ] Poids déclarés dans `POIDS_CRITERES` pour chaque critère
- [ ] Score NEUTRE (0.5) géré dans les deux sens (avantages + contraintes)
- [ ] Critères ignorés si `undefined`, `null`, ou `"ne-sait-pas"`
- [ ] Règles d'exclusion déclarées dans `REGLES_EXCLUSION` et portées par l'entrée du registre

### Fiabilité

- [ ] `null` considéré comme renseigné (recherche faite, pas de résultat)
- [ ] `undefined` considéré comme non renseigné (donnée indisponible)
- [ ] `"ne-sait-pas"` considéré comme non renseigné
- [ ] Note arrondie au 0.5 le plus proche sur une échelle de 0 à 10

### Cache

- [ ] Invalidation si `"ne-sait-pas"` présent dans les complémentaires
- [ ] Comparaison des 9 champs complémentaires requis pour la clé de cache
- [ ] TTL de 24 heures respecté

### Tests

- [ ] Test du calcul pour chaque usage
- [ ] Test de la fiabilité avec `null`, `undefined`, `"ne-sait-pas"`
- [ ] Test du cache (hit, miss, invalidation)
- [ ] Test du mode détaillé
