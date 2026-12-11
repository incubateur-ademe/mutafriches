# Sources de données externes

> Document généré automatiquement par `pnpm docs:sources:gen` à partir de
> `SOURCES_DONNEES` (packages/shared-types). Ne pas éditer à la main : la page UI
> `/documentation-donnees` et l'export PDF partagent la même source de vérité.

Pour chaque source de données externe mobilisée par Mutafriches : les champs récupérés,
la façon dont ils sont traités dans l'algorithme de mutabilité, et les critères d'évaluation
qu'ils alimentent.

## Comment sont utilisées ces données

L'analyse de mutabilité repose sur 32 critères, notés pour 7 usages possibles d'une friche.
22 critères sont **enrichis automatiquement** à partir des sources ci-dessous ; 10 sont
**saisis manuellement** par l'utilisateur. Chaque critère porte un poids ; le poids total
est de 34. La part des critères effectivement renseignés détermine l'indice de fiabilité
de l'analyse.

## Sources enrichies automatiquement

### Cadastre

- **Type** : API externe
- **Opérateur** : IGN — API Carto
- **Documentation** : https://apicarto.ign.fr/api/doc/cadastre

**Champs récupérés**

- Identifiant parcellaire (idu)
- Contenance (surface en m²)
- Section et numéro
- Commune et code INSEE
- Géométrie de la parcelle (centroïde, contour)

**Traitement dans l'algorithme**

La contenance cadastrale initialise la surface du site, classée par seuils (< 10 000 m², < 15 000 m², jusqu'à 50 000 m², au-delà). La géométrie et les coordonnées servent de socle à tous les autres appels géolocalisés.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Surface du site | 2 |

### Base de Données Nationale du Bâtiment (BDNB)

- **Type** : API externe
- **Opérateur** : CSTB
- **Documentation** : https://api.bdnb.io/

**Champs récupérés**

- Surface d'emprise au sol des bâtiments de la parcelle

**Traitement dans l'algorithme**

La surface bâtie est agrégée sur la parcelle puis classée par seuils. Elle sert aussi à dériver automatiquement le critère « raccordement à l'eau » (> 20 m² bâti => raccordé, cf. ADR-0019). Cette donnée évolue peu : elle est conservée 30 jours par parcelle (cf. ADR-0052) avant d'être redemandée à la BDNB.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Surface bâtie | 2 |

### Réseau électrique (Enedis Open Data)

- **Type** : API externe
- **Opérateur** : Enedis
- **Documentation** : https://data.enedis.fr/

**Champs récupérés**

- Distance au poste électrique le plus proche (rayon 5 km)
- Distance au réseau basse tension, aérien et souterrain (rayon 500 m)

**Traitement dans l'algorithme**

La distance au point de raccordement le plus proche, poste ou ligne, est classée par seuils (proche, intermédiaire, éloigné) pour évaluer la facilité de raccordement électrique.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Distance au raccordement électrique | 1 |

### Réseaux de chaleur urbains (France Chaleur Urbaine)

- **Type** : Référentiel local
- **Opérateur** : France Chaleur Urbaine — ministère de la Transition écologique
- **Documentation** : https://www.data.gouv.fr/dataservices/api-france-chaleur-urbaine

**Champs récupérés**

- Tracés des réseaux de chaleur et de froid urbains, importés dans la base PostGIS `raw_reseaux_chaleur` (1 307 réseaux, environ 10 400 km de canalisations)

**Traitement dans l'algorithme**

La distance entre le site et le tracé le plus proche est calculée localement, puis comparée à un seuil unique de 500 m : sous ce seuil, la possibilité de raccordement valorise fortement les usages résidentiel, équipements et culture, et positivement les locaux d'activité. Au-delà, l'effet est neutre pour les sept usages. Un site sans réseau dans le rayon de recherche est traité comme situé au-delà du seuil. Pour les réseaux dont seul l'emplacement de la chaufferie est publié (18 % du référentiel), la distance obtenue est un majorant.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Distance au réseau de chaleur | 1 |

### Transport et accessibilité

- **Type** : API externe
- **Opérateur** : API Annuaire de l'administration, IGN Géoplateforme, data.gouv.fr
- **Documentation** : https://www.geoportail.gouv.fr/

**Champs récupérés**

- Coordonnées de la mairie (API Annuaire) pour situer le centre-ville
- Tronçons autoroutiers, voies express et bretelles (IGN WFS BD TOPO), d'où sont déduites les entrées d'autoroute
- Distance par la route jusqu'aux entrées les plus proches (service de calcul d'itinéraire IGN Géoplateforme)
- Arrêts de transport en commun (référentiel GTFS local, base PostGIS)

**Traitement dans l'algorithme**

La proximité de la mairie détermine si le site est en centre-ville (booléen). La distance par la route jusqu'à l'entrée d'autoroute ou de voie express la plus proche est classée en tranches (moins de 1 km, 1 à 2 km, 2 à 5 km, au-delà) ; un site sans accès dans un rayon de 50 km est traité comme situé au-delà de 5 km. La distance à l'arrêt de transport le plus proche est comparée à un seuil de 500 m.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Site en centre-ville | 1 |
| Distance aux transports en commun | 1 |
| Distance par la route à un accès autoroutier | 0.5 |

### Commerces et services de proximité (BPE)

- **Type** : Référentiel local
- **Opérateur** : INSEE — Base Permanente des Équipements
- **Documentation** : https://www.insee.fr/fr/metadonnees/source/serie/s1161

**Champs récupérés**

- Équipements et commerces géolocalisés autour du site (base PostGIS `raw_bpe`)

**Traitement dans l'algorithme**

La présence d'au moins un commerce ou service dans le rayon de recherche produit un booléen de proximité commerces / services.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Proximité commerces et services | 1 |

### Logements vacants (LOVAC)

- **Type** : Référentiel local
- **Opérateur** : Cerema / DGALN
- **Documentation** : https://www.data.gouv.fr/fr/datasets/logements-vacants-du-parc-prive-par-commune-lovac/

**Champs récupérés**

- Taux de logements vacants de la commune (référentiel annuel local `raw_lovac`)

**Traitement dans l'algorithme**

Le taux communal de logements vacants est classé par seuils : un taux élevé pénalise les usages résidentiels (marché détendu) et favorise d'autres vocations.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Taux de logements vacants | 1 |

### Zonage réglementaire et patrimonial (Géoportail de l'urbanisme)

- **Type** : API externe
- **Opérateur** : IGN — API Carto GPU
- **Documentation** : https://apicarto.ign.fr/api/doc/gpu

**Champs récupérés**

- Zone du PLU (libellé, type de zone : U, AU, A, N…)
- Secteurs de carte communale
- Servitudes d'utilité publique patrimoniales (AC1 monuments, AC2 sites, AC4 abords)

**Traitement dans l'algorithme**

La zone du PLU est normalisée en catégories réglementaires (urbaine habitat/activité/équipement, à urbaniser, agricole, naturelle…). Les servitudes patrimoniales déterminent le zonage patrimonial (site inscrit/classé, périmètre ABF).

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Zonage réglementaire | 2 |
| Zonage patrimonial | 1 |

### Zonage environnemental

- **Type** : API externe
- **Opérateur** : IGN — API Carto Nature
- **Documentation** : https://apicarto.ign.fr/api/doc/nature

**Champs récupérés**

- Natura 2000 (directives Habitats et Oiseaux)
- ZNIEFF de type 1 et 2
- Parcs naturels régionaux
- Réserves naturelles nationales et de Corse, avec leurs périmètres de protection

**Traitement dans l'algorithme**

L'intersection ou la proximité avec un zonage de protection est normalisée en niveau (hors zone, proximité, ZNIEFF, Natura 2000, réserve naturelle), du plus favorable à l'aménagement au plus contraignant. Si une couche ne répond pas, le critère reste indéterminé plutôt que « hors zone ».

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Zonage environnemental | 1 |

### Zonage ABC (tension du marché du logement)

- **Type** : Référentiel local
- **Opérateur** : DGALN — data.gouv.fr
- **Documentation** : https://www.data.gouv.fr/fr/datasets/zonage-abc/

**Champs récupérés**

- Zone ABC en vigueur de la commune, Abis à C (référentiel local `raw_zonage_abc`)

**Traitement dans l'algorithme**

La zone ABC de la commune qualifie la tension du marché du logement et pondère la pertinence de l'usage résidentiel.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Zonage ABC (logement) | 0.5 |

### GéoRisques — risques naturels

- **Type** : API externe
- **Opérateur** : BRGM / Ministère de la Transition écologique
- **Documentation** : https://www.georisques.gouv.fr/doc-api

**Champs récupérés**

- Aléa retrait-gonflement des argiles (niveau d'exposition)
- Cavités souterraines à proximité (rayon 1 km)
- Zones inondables : TRI, atlas des zones inondables (AZI), PAPI, plan de prévention des risques naturels couvrant le site et l'inondation (PPR inondation, littoral ou multirisque)

**Traitement dans l'algorithme**

L'aléa argiles est ramené à trois niveaux (aucun, faible/moyen, fort). La présence de cavités et l'exposition au risque d'inondation (agrégée sur plusieurs référentiels) sont ramenées à des booléens qui pénalisent le bâti et favorisent la renaturation.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Retrait-gonflement des argiles | 0.5 |
| Cavités souterraines | 0.5 |
| Risque d'inondation | 1 |

### GéoRisques — risques technologiques et pollution

- **Type** : API externe
- **Opérateur** : BRGM / Ministère de la Transition écologique + ADEME
- **Documentation** : https://www.georisques.gouv.fr/doc-api

**Champs récupérés**

- Installations classées pour la protection de l'environnement (ICPE : régime, état d'activité, statut Seveso)
- Secteurs d'information sur les sols (SIS)
- Anciens sites industriels et activités de service (CASIAS) recensés à moins de 100 m du site
- Sites et sols pollués (référentiel local ADEME, base PostGIS)

**Traitement dans l'algorithme**

Seules comptent les ICPE soumises à autorisation ou à enregistrement : les fiches « Autres régimes » et « Non ICPE » sont écartées. Une telle installation en exploitation à 250 m au plus, ou un secteur SIS à moins de 1 km, produit le booléen « risques technologiques » (favorable à l'industrie, défavorable au résidentiel). Un site pollué ADEME à moins de 500 m, une ICPE soumise à autorisation ou à enregistrement, en exploitation ou fermée, à 100 m au plus, un SIS à moins de 1 km, ou un ancien site industriel CASIAS à moins de 100 m, signale par ailleurs le site comme potentiellement pollué : « Oui » est alors proposé d'office à la question sur la pollution, que l'utilisateur confirme ou corrige. CASIAS recense des activités passées, sans pollution avérée : son rayon est volontairement court.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Présence de risques technologiques | 1 |

### Zones d'accélération et d'exclusion des énergies renouvelables (loi APER)

- **Type** : API externe
- **Opérateur** : IGN Géoplateforme, OFB
- **Documentation** : https://data.geopf.fr/

**Champs récupérés**

- Appartenance à une zone d'accélération des EnR (nom, filière, détail de filière)
- Appartenance à une zone d'interdiction des EnR au titre de la loi APER (couche OFB distincte, régime « toutes ENR sauf toiture » ou « éolien uniquement »)

**Traitement dans l'algorithme**

L'appartenance à une zone d'accélération des EnR est ramenée à un niveau grossier (non, oui, ombrière) qui valorise l'usage photovoltaïque (cf. ADR-0013). Une zone d'interdiction visant toutes les EnR hors toiture prime sur une zone d'accélération et rend l'usage photovoltaïque très défavorable, sans effet sur les six autres usages ; une interdiction limitée à l'éolien est sans effet, aucun usage de la matrice ne portant cette filière.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Zone d'accélération des EnR | 1 |

### Installations terminales embranchées fret (ITE 3000)

- **Type** : Référentiel local
- **Opérateur** : Cerema — Base ITE 3000
- **Documentation** : https://www.data.gouv.fr/datasets/base-de-donnees-des-installations-terminales-embranchees-fret-en-france-ite-3000

**Champs récupérés**

- Installations terminales embranchées géolocalisées autour du site : nom, état et distance (base PostGIS `raw_ite_fret`)

**Traitement dans l'algorithme**

La distance à l'ITE la plus proche est classée selon le seuil de 1 km, croisé avec l'état de l'embranchement (< 1 km bon état, < 1 km mauvais état, > 1 km). Le raccordement fret valorise l'usage industriel.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Distance à une installation terminale embranchée fret | 0.5 |

### Îlots de chaleur urbain (ICU)

- **Type** : Référentiel local
- **Opérateur** : CSTB — projet SCO Sat4BDNB
- **Documentation** : https://www.data.gouv.fr/datasets/cartographie-nationale-des-indicateurs-lies-a-lilot-de-chaleur-urbain

**Champs récupérés**

- Intensité maximale absolue de l'îlot de chaleur urbain (°C) de la zone contenant le site, ou de la zone la plus proche à moins de 150 m (base PostGIS `raw_icu`, 1 955 zones sur environ 600 communes)

**Traitement dans l'algorithme**

Aucun : la donnée est restituée à titre informatif et n'entre pas dans le calcul de mutabilité ni dans la fiabilité (ADR-0034). Elle est ramenée à trois états via le seuil de 5,5 °C — concerné, non concerné, ou commune hors périmètre d'étude. Les zones ne couvrant que l'enveloppe urbaine dense des communes étudiées, un site sans zone à proximité dans une commune étudiée est déclaré non concerné (ADR-0037).

**Critères d'évaluation alimentés**

Aucun : cette source alimente une donnée informative, restituée à l'utilisateur sans effet sur l'indice de mutabilité ni sur la fiabilité.

### Quartiers prioritaires de la politique de la ville (QPV)

- **Type** : Référentiel local
- **Opérateur** : ANCT — Agence nationale de la cohésion des territoires
- **Documentation** : https://www.data.gouv.fr/datasets/quartiers-prioritaires-de-la-politique-de-la-ville-qpv

**Champs récupérés**

- Appartenance du site à un quartier prioritaire, par test spatial du centroïde contre les périmètres du millésime 2024 (base PostGIS `raw_qpv`, 1 584 quartiers sur 834 communes)

**Traitement dans l'algorithme**

Ramenée à un booléen. En quartier prioritaire, la reconversion sert directement les politiques de renouvellement urbain : très positif pour le résidentiel et les équipements publics, très négatif pour les locaux d'activité, négatif pour le photovoltaïque au sol, neutre pour la culture, l'industrie et la renaturation. Hors quartier prioritaire, le critère est neutre sur les sept usages.

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Quartier prioritaire de la politique de la ville | 1 |

### Zones de contrainte réseau pour les projets EnR

- **Type** : Référentiel local
- **Opérateur** : Enedis, en lien avec RTE
- **Documentation** : https://openservices.enedis.fr/service/carte-zones-contrainte-projets-enr/

**Champs récupérés**

- Statut de la zone de poste source contenant le centroïde du site (très favorable, favorable, en tension, saturée), par test spatial contre la carte Enedis des zones en contrainte pour raccorder de nouveaux projets de production HTA/BT (base PostGIS `raw_zones_contrainte_enr`, environ 2 300 zones, rafraîchie chaque mois)

**Traitement dans l'algorithme**

Ramené à un booléen : seule une zone saturée compte comme saturée, une zone en tension restant raccordable. En zone saturée, très négatif pour le photovoltaïque, neutre pour les six autres usages ; hors zone saturée, neutre sur les sept usages. Hors périmètre Enedis (entreprises locales de distribution), la donnée est indisponible. Données indicatives, sans valeur contractuelle (ADR-0046).

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Saturation du réseau électrique pour les projets EnR | 1 |

### Fonciers à usage d'activités (Fusac) : zones d'activité économique

- **Type** : Référentiel local
- **Opérateur** : Cerema
- **Documentation** : https://datafoncier.cerema.fr/fusac

**Champs récupérés**

- Appartenance du site à une zone d'activité économique, par test spatial du centroïde contre les sites d'activité de type « zone d'activité économique » en activité du millésime 2025 (base PostGIS `raw_zae`, environ 45 000 sites, rafraîchie à chaque millésime). Donnée indisponible en outre-mer

**Traitement dans l'algorithme**

Ramenée à un booléen. En zone d'activité économique, très positif pour l'industrie et les locaux d'activité, négatif pour le résidentiel, neutre pour les quatre autres usages. Hors zone, le critère est neutre sur les sept usages. La base Fusac n'est pas un zonage réglementaire : plus de la moitié des zones proviennent d'OpenStreetMap, le reste de zones d'urbanisme à vocation économique. Un site dont le centre est hors zone mais qui en recouvre une partie est déclaré hors zone (ADR-0049).

**Critères d'évaluation alimentés**

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Au sein d'une zone d'activité économique | 1 |

### Fichiers des parcelles des personnes morales

- **Type** : Référentiel local
- **Opérateur** : DGFiP
- **Documentation** : https://www.data.gouv.fr/datasets/fichiers-des-locaux-et-des-parcelles-des-personnes-morales

**Champs récupérés**

- Catégorie du propriétaire de chaque parcelle du site détenue par une personne morale (État, collectivité, établissement public, société HLM, société d'économie mixte, société ou association privée, copropriété ou bien non délimité), lue dans la situation au 1er janvier publiée chaque année (base `raw_parcelles_personnes_morales`, une ligne par commune). Ni la dénomination ni le SIREN du propriétaire ne sont conservés

**Traitement dans l'algorithme**

Aucun : la donnée n'entre ni dans le calcul de mutabilité ni dans la fiabilité. Elle présélectionne le critère saisi « Type de propriétaire », que l'utilisateur confirme ou corrige. Les biens des particuliers, des sociétés unipersonnelles et des entrepreneurs individuels ne figurent pas dans le fichier : dès qu'une parcelle du site en est absente, rien n'est présélectionné. Un office public de l'habitat est proposé en « Public », une société HLM en « Privé », une société d'économie mixte en « Mixte » (ADR-0063).

**Critères d'évaluation alimentés**

Aucun : cette source alimente une donnée informative, restituée à l'utilisateur sans effet sur l'indice de mutabilité ni sur la fiabilité.

## Critères saisis manuellement

Ces critères ne proviennent pas d'une source externe : ils sont renseignés par l'utilisateur
lors de la qualification du site. Le raccordement à l'eau est un cas particulier, dérivé
automatiquement de la surface bâtie (cf. ADR-0019).

| Critère d'évaluation alimenté | Poids |
| --- | --- |
| Type de propriétaire | 1 |
| Raccordement aux réseaux d'eau | 1 |
| Valeur patrimoniale des constructions | 1 |
| État du bâti | 2 |
| Présence de pollution | 2 |
| Qualité de la voie de desserte | 0.5 |
| Intérêt du paysage environnant | 1 |
| Trame verte et bleue | 1 |
| Présence d'espèces protégées | 1 |
| Présence d'une zone humide | 1 |
