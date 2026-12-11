import { SourceEnrichissement } from "../enrichissement";
import { CRITERES_METADATA_LIST } from "../recapitulatif/criteres.metadata";
import { CritereMetadata } from "../recapitulatif/recapitulatif.types";
import { SourceDonnees } from "./sources-donnees.types";

/**
 * Affiché à la place du tableau des critères pour une source qui n'en alimente aucun,
 * parce qu'elle ne sert qu'à restituer une donnée informative.
 */
export const MENTION_SOURCE_SANS_CRITERE =
  "Aucun : cette source alimente une donnée informative, restituée à l'utilisateur sans effet " +
  "sur l'indice de mutabilité ni sur la fiabilité.";

/**
 * Documentation partenaires des sources de données externes.
 *
 * Source de vérité unique consommée par la page UI, l'export PDF et la doc Markdown.
 * Chaque bloc regroupe une ou plusieurs valeurs de SourceEnrichissement ; les critères
 * d'évaluation alimentés (et leur poids) sont dérivés de CRITERES_METADATA, jamais re-saisis.
 */
export const SOURCES_DONNEES: SourceDonnees[] = [
  {
    id: "cadastre",
    nom: "Cadastre",
    organisme: "IGN — API Carto",
    type: "api-externe",
    urlDoc: "https://apicarto.ign.fr/api/doc/cadastre",
    sourcesEnrichissement: [SourceEnrichissement.CADASTRE],
    champsRecuperes: [
      "Identifiant parcellaire (idu)",
      "Contenance (surface en m²)",
      "Section et numéro",
      "Commune et code INSEE",
      "Géométrie de la parcelle (centroïde, contour)",
    ],
    traitementAlgo:
      "La contenance cadastrale initialise la surface du site, classée par seuils (< 10 000 m², " +
      "< 15 000 m², jusqu'à 50 000 m², au-delà). La géométrie et les coordonnées servent de socle à tous " +
      "les autres appels géolocalisés.",
  },
  {
    id: "bdnb",
    nom: "Base de Données Nationale du Bâtiment (BDNB)",
    organisme: "CSTB",
    type: "api-externe",
    urlDoc: "https://api.bdnb.io/",
    sourcesEnrichissement: [SourceEnrichissement.BDNB_SURFACE_BATIE],
    champsRecuperes: ["Surface d'emprise au sol des bâtiments de la parcelle"],
    traitementAlgo:
      "La surface bâtie est agrégée sur la parcelle puis classée par seuils. Elle sert aussi à dériver " +
      "automatiquement le critère « raccordement à l'eau » (> 20 m² bâti => raccordé, cf. ADR-0019). " +
      "Cette donnée évolue peu : elle est conservée 30 jours par parcelle (cf. ADR-0052) avant d'être " +
      "redemandée à la BDNB.",
  },
  {
    id: "enedis",
    nom: "Réseau électrique (Enedis Open Data)",
    organisme: "Enedis",
    type: "api-externe",
    urlDoc: "https://data.enedis.fr/",
    sourcesEnrichissement: [SourceEnrichissement.ENEDIS_RACCORDEMENT],
    champsRecuperes: [
      "Distance au poste électrique le plus proche (rayon 5 km)",
      "Distance au réseau basse tension, aérien et souterrain (rayon 500 m)",
    ],
    traitementAlgo:
      "La distance au point de raccordement le plus proche, poste ou ligne, est classée par seuils (proche, " +
      "intermédiaire, éloigné) pour évaluer la facilité de raccordement électrique.",
  },
  {
    id: "france-chaleur-urbaine",
    nom: "Réseaux de chaleur urbains (France Chaleur Urbaine)",
    organisme: "France Chaleur Urbaine — ministère de la Transition écologique",
    type: "referentiel-local",
    urlDoc: "https://www.data.gouv.fr/dataservices/api-france-chaleur-urbaine",
    sourcesEnrichissement: [SourceEnrichissement.FRANCE_CHALEUR_URBAINE],
    champsRecuperes: [
      "Tracés des réseaux de chaleur et de froid urbains, importés dans la base PostGIS " +
        "`raw_reseaux_chaleur` (1 307 réseaux, environ 10 400 km de canalisations)",
    ],
    traitementAlgo:
      "La distance entre le site et le tracé le plus proche est calculée localement, puis comparée " +
      "à un seuil unique de 500 m : sous ce seuil, la possibilité de raccordement valorise " +
      "fortement les usages résidentiel, équipements et culture, et positivement les locaux d'activité. " +
      "Au-delà, l'effet est neutre pour les sept usages. Un site sans réseau dans le rayon de " +
      "recherche est traité comme situé au-delà du seuil. Pour les réseaux dont seul " +
      "l'emplacement de la chaufferie est publié (18 % du référentiel), la distance obtenue est " +
      "un majorant.",
  },
  {
    id: "transport-accessibilite",
    nom: "Transport et accessibilité",
    organisme: "API Annuaire de l'administration, IGN Géoplateforme, data.gouv.fr",
    type: "api-externe",
    urlDoc: "https://www.geoportail.gouv.fr/",
    sourcesEnrichissement: [
      SourceEnrichissement.SERVICE_PUBLIC,
      SourceEnrichissement.IGN_WFS,
      SourceEnrichissement.IGN_ITINERAIRE,
      SourceEnrichissement.TRANSPORT_DATA_GOUV,
    ],
    champsRecuperes: [
      "Coordonnées de la mairie (API Annuaire) pour situer le centre-ville",
      "Tronçons autoroutiers, voies express et bretelles (IGN WFS BD TOPO), d'où sont déduites les entrées d'autoroute",
      "Distance par la route jusqu'aux entrées les plus proches (service de calcul d'itinéraire IGN Géoplateforme)",
      "Arrêts de transport en commun (référentiel GTFS local, base PostGIS)",
    ],
    traitementAlgo:
      "La proximité de la mairie détermine si le site est en centre-ville (booléen). La distance " +
      "par la route jusqu'à l'entrée d'autoroute ou de voie express la plus proche est classée en " +
      "tranches (moins de 1 km, 1 à 2 km, 2 à 5 km, au-delà) ; un site sans accès dans un rayon de " +
      "50 km est traité comme situé au-delà de 5 km. La distance à l'arrêt de transport le plus " +
      "proche est comparée à un seuil de 500 m.",
  },
  {
    id: "bpe-commerces",
    nom: "Commerces et services de proximité (BPE)",
    organisme: "INSEE — Base Permanente des Équipements",
    type: "referentiel-local",
    urlDoc: "https://www.insee.fr/fr/metadonnees/source/serie/s1161",
    sourcesEnrichissement: [SourceEnrichissement.BPE],
    champsRecuperes: [
      "Équipements et commerces géolocalisés autour du site (base PostGIS `raw_bpe`)",
    ],
    traitementAlgo:
      "La présence d'au moins un commerce ou service dans le rayon de recherche produit un booléen de " +
      "proximité commerces / services.",
  },
  {
    id: "lovac",
    nom: "Logements vacants (LOVAC)",
    organisme: "Cerema / DGALN",
    type: "referentiel-local",
    urlDoc:
      "https://www.data.gouv.fr/fr/datasets/logements-vacants-du-parc-prive-par-commune-lovac/",
    sourcesEnrichissement: [SourceEnrichissement.LOVAC],
    champsRecuperes: [
      "Taux de logements vacants de la commune (référentiel annuel local `raw_lovac`)",
    ],
    traitementAlgo:
      "Le taux communal de logements vacants est classé par seuils : un taux élevé pénalise les usages " +
      "résidentiels (marché détendu) et favorise d'autres vocations.",
  },
  {
    id: "zonage-gpu",
    nom: "Zonage réglementaire et patrimonial (Géoportail de l'urbanisme)",
    organisme: "IGN — API Carto GPU",
    type: "api-externe",
    urlDoc: "https://apicarto.ign.fr/api/doc/gpu",
    sourcesEnrichissement: [SourceEnrichissement.API_CARTO_GPU],
    champsRecuperes: [
      "Zone du PLU (libellé, type de zone : U, AU, A, N…)",
      "Secteurs de carte communale",
      "Servitudes d'utilité publique patrimoniales (AC1 monuments, AC2 sites, AC4 abords)",
    ],
    traitementAlgo:
      "La zone du PLU est normalisée en catégories réglementaires (urbaine habitat/activité/équipement, " +
      "à urbaniser, agricole, naturelle…). Les servitudes patrimoniales déterminent le zonage patrimonial " +
      "(site inscrit/classé, périmètre ABF).",
  },
  {
    id: "zonage-nature",
    nom: "Zonage environnemental",
    organisme: "IGN — API Carto Nature",
    type: "api-externe",
    urlDoc: "https://apicarto.ign.fr/api/doc/nature",
    sourcesEnrichissement: [SourceEnrichissement.API_CARTO_NATURE],
    champsRecuperes: [
      "Natura 2000 (directives Habitats et Oiseaux)",
      "ZNIEFF de type 1 et 2",
      "Parcs naturels régionaux",
      "Réserves naturelles nationales et de Corse, avec leurs périmètres de protection",
    ],
    traitementAlgo:
      "L'intersection ou la proximité avec un zonage de protection est normalisée en niveau " +
      "(hors zone, proximité, ZNIEFF, Natura 2000, réserve naturelle), du plus favorable à l'aménagement " +
      "au plus contraignant. Si une couche ne répond pas, le critère reste indéterminé plutôt que " +
      "« hors zone ».",
  },
  {
    id: "zonage-abc",
    nom: "Zonage ABC (tension du marché du logement)",
    organisme: "DGALN — data.gouv.fr",
    type: "referentiel-local",
    urlDoc: "https://www.data.gouv.fr/fr/datasets/zonage-abc/",
    sourcesEnrichissement: [SourceEnrichissement.ZONAGE_ABC_LOGEMENT],
    champsRecuperes: [
      "Zone ABC en vigueur de la commune, Abis à C (référentiel local `raw_zonage_abc`)",
    ],
    traitementAlgo:
      "La zone ABC de la commune qualifie la tension du marché du logement et pondère la pertinence " +
      "de l'usage résidentiel.",
  },
  {
    id: "georisques-naturels",
    nom: "GéoRisques — risques naturels",
    organisme: "BRGM / Ministère de la Transition écologique",
    type: "api-externe",
    urlDoc: "https://www.georisques.gouv.fr/doc-api",
    sourcesEnrichissement: [
      SourceEnrichissement.GEORISQUES_RGA,
      SourceEnrichissement.GEORISQUES_CAVITES,
      SourceEnrichissement.GEORISQUES_TRI,
    ],
    champsRecuperes: [
      "Aléa retrait-gonflement des argiles (niveau d'exposition)",
      "Cavités souterraines à proximité (rayon 1 km)",
      "Zones inondables : TRI, atlas des zones inondables (AZI), PAPI, plan de prévention des " +
        "risques naturels couvrant le site et l'inondation (PPR inondation, littoral ou multirisque)",
    ],
    traitementAlgo:
      "L'aléa argiles est ramené à trois niveaux (aucun, faible/moyen, fort). La présence de cavités et " +
      "l'exposition au risque d'inondation (agrégée sur plusieurs référentiels) sont ramenées à des " +
      "booléens qui pénalisent le bâti et favorisent la renaturation.",
  },
  {
    id: "georisques-technologiques",
    nom: "GéoRisques — risques technologiques et pollution",
    organisme: "BRGM / Ministère de la Transition écologique + ADEME",
    type: "api-externe",
    urlDoc: "https://www.georisques.gouv.fr/doc-api",
    sourcesEnrichissement: [
      SourceEnrichissement.GEORISQUES_ICPE,
      SourceEnrichissement.GEORISQUES_CASIAS,
    ],
    champsRecuperes: [
      "Installations classées pour la protection de l'environnement (ICPE : régime, état d'activité, statut Seveso)",
      "Secteurs d'information sur les sols (SIS)",
      "Anciens sites industriels et activités de service (CASIAS) recensés à moins de 100 m du site",
      "Sites et sols pollués (référentiel local ADEME, base PostGIS)",
    ],
    traitementAlgo:
      "Seules comptent les ICPE soumises à autorisation ou à enregistrement : les fiches « Autres " +
      "régimes » et « Non ICPE » sont écartées. Une telle installation en exploitation à 250 m au " +
      "plus, ou un secteur SIS à moins de 1 km, produit le booléen « risques technologiques » " +
      "(favorable à l'industrie, défavorable au résidentiel). Un site pollué ADEME à moins de 500 m, " +
      "une ICPE soumise à autorisation ou à enregistrement, en exploitation ou fermée, à 100 m au " +
      "plus, un SIS à moins de 1 km, ou un ancien site industriel CASIAS à moins de 100 m, signale " +
      "par ailleurs le site comme potentiellement pollué : « Oui » est alors proposé " +
      "d'office à la question sur la pollution, que l'utilisateur confirme ou corrige. CASIAS recense " +
      "des activités passées, sans pollution avérée : son rayon est volontairement court.",
  },
  {
    id: "zaer",
    nom: "Zones d'accélération et d'exclusion des énergies renouvelables (loi APER)",
    organisme: "IGN Géoplateforme, OFB",
    type: "api-externe",
    urlDoc: "https://data.geopf.fr/",
    sourcesEnrichissement: [SourceEnrichissement.ZAER],
    champsRecuperes: [
      "Appartenance à une zone d'accélération des EnR (nom, filière, détail de filière)",
      "Appartenance à une zone d'interdiction des EnR au titre de la loi APER (couche OFB distincte, " +
        "régime « toutes ENR sauf toiture » ou « éolien uniquement »)",
    ],
    traitementAlgo:
      "L'appartenance à une zone d'accélération des EnR est ramenée à un niveau grossier (non, oui, " +
      "ombrière) qui valorise l'usage photovoltaïque (cf. ADR-0013). Une zone d'interdiction visant " +
      "toutes les EnR hors toiture prime sur une zone d'accélération et rend l'usage photovoltaïque " +
      "très défavorable, sans effet sur les six autres usages ; une interdiction limitée à l'éolien " +
      "est sans effet, aucun usage de la matrice ne portant cette filière.",
  },
  {
    id: "ite-fret",
    nom: "Installations terminales embranchées fret (ITE 3000)",
    organisme: "Cerema — Base ITE 3000",
    type: "referentiel-local",
    urlDoc:
      "https://www.data.gouv.fr/datasets/base-de-donnees-des-installations-terminales-embranchees-fret-en-france-ite-3000",
    sourcesEnrichissement: [SourceEnrichissement.ITE_FRET],
    champsRecuperes: [
      "Installations terminales embranchées géolocalisées autour du site : nom, état et distance " +
        "(base PostGIS `raw_ite_fret`)",
    ],
    traitementAlgo:
      "La distance à l'ITE la plus proche est classée selon le seuil de 1 km, croisé avec l'état de " +
      "l'embranchement (< 1 km bon état, < 1 km mauvais état, > 1 km). Le raccordement fret valorise " +
      "l'usage industriel.",
  },
  {
    id: "icu",
    nom: "Îlots de chaleur urbain (ICU)",
    organisme: "CSTB — projet SCO Sat4BDNB",
    type: "referentiel-local",
    urlDoc:
      "https://www.data.gouv.fr/datasets/cartographie-nationale-des-indicateurs-lies-a-lilot-de-chaleur-urbain",
    sourcesEnrichissement: [SourceEnrichissement.ICU],
    champsRecuperes: [
      "Intensité maximale absolue de l'îlot de chaleur urbain (°C) de la zone contenant le site, " +
        "ou de la zone la plus proche à moins de 150 m (base PostGIS `raw_icu`, 1 955 zones sur " +
        "environ 600 communes)",
    ],
    traitementAlgo:
      "Aucun : la donnée est restituée à titre informatif et n'entre pas dans le calcul de " +
      "mutabilité ni dans la fiabilité (ADR-0034). Elle est ramenée à trois états via le seuil " +
      "de 5,5 °C — concerné, non concerné, ou commune hors périmètre d'étude. Les zones ne " +
      "couvrant que l'enveloppe urbaine dense des communes étudiées, un site sans zone à " +
      "proximité dans une commune étudiée est déclaré non concerné (ADR-0037).",
  },
  {
    id: "qpv",
    nom: "Quartiers prioritaires de la politique de la ville (QPV)",
    organisme: "ANCT — Agence nationale de la cohésion des territoires",
    type: "referentiel-local",
    urlDoc:
      "https://www.data.gouv.fr/datasets/quartiers-prioritaires-de-la-politique-de-la-ville-qpv",
    sourcesEnrichissement: [SourceEnrichissement.QPV],
    champsRecuperes: [
      "Appartenance du site à un quartier prioritaire, par test spatial du centroïde contre les " +
        "périmètres du millésime 2024 (base PostGIS `raw_qpv`, 1 584 quartiers sur 834 communes)",
    ],
    traitementAlgo:
      "Ramenée à un booléen. En quartier prioritaire, la reconversion sert directement les " +
      "politiques de renouvellement urbain : très positif pour le résidentiel et les équipements " +
      "publics, très négatif pour les locaux d'activité, négatif pour le photovoltaïque au sol, neutre " +
      "pour la culture, l'industrie et la renaturation. Hors quartier prioritaire, le critère " +
      "est neutre sur les sept usages.",
  },
  {
    id: "zones-contrainte-enr",
    nom: "Zones de contrainte réseau pour les projets EnR",
    organisme: "Enedis, en lien avec RTE",
    type: "referentiel-local",
    urlDoc: "https://openservices.enedis.fr/service/carte-zones-contrainte-projets-enr/",
    sourcesEnrichissement: [SourceEnrichissement.ZONES_CONTRAINTE_ENR],
    champsRecuperes: [
      "Statut de la zone de poste source contenant le centroïde du site (très favorable, " +
        "favorable, en tension, saturée), par test spatial contre la carte Enedis des zones en " +
        "contrainte pour raccorder de nouveaux projets de production HTA/BT (base PostGIS " +
        "`raw_zones_contrainte_enr`, environ 2 300 zones, rafraîchie chaque mois)",
    ],
    traitementAlgo:
      "Ramené à un booléen : seule une zone saturée compte comme saturée, une zone en tension " +
      "restant raccordable. En zone saturée, très négatif pour le photovoltaïque, neutre pour " +
      "les six autres usages ; hors zone saturée, neutre sur les sept usages. Hors périmètre " +
      "Enedis (entreprises locales de distribution), la donnée est indisponible. Données " +
      "indicatives, sans valeur contractuelle (ADR-0046).",
  },
  {
    id: "zae-fusac",
    nom: "Fonciers à usage d'activités (Fusac) : zones d'activité économique",
    organisme: "Cerema",
    type: "referentiel-local",
    urlDoc: "https://datafoncier.cerema.fr/fusac",
    sourcesEnrichissement: [SourceEnrichissement.ZAE_FUSAC],
    champsRecuperes: [
      "Appartenance du site à une zone d'activité économique, par test spatial du centroïde " +
        "contre les sites d'activité de type « zone d'activité économique » en activité du " +
        "millésime 2025 (base PostGIS `raw_zae`, environ 45 000 sites, rafraîchie à chaque " +
        "millésime). Donnée indisponible en outre-mer",
    ],
    traitementAlgo:
      "Ramenée à un booléen. En zone d'activité économique, très positif pour l'industrie et " +
      "les locaux d'activité, négatif pour le résidentiel, neutre pour les quatre autres " +
      "usages. Hors zone, le critère est neutre sur les sept usages. La base Fusac " +
      "n'est pas un zonage réglementaire : plus de la moitié des zones proviennent " +
      "d'OpenStreetMap, le reste de zones d'urbanisme à vocation économique. Un site dont le " +
      "centre est hors zone mais qui en recouvre une partie est déclaré hors zone (ADR-0049).",
  },
  {
    id: "parcelles-personnes-morales",
    nom: "Fichiers des parcelles des personnes morales",
    organisme: "DGFiP",
    type: "referentiel-local",
    urlDoc:
      "https://www.data.gouv.fr/datasets/fichiers-des-locaux-et-des-parcelles-des-personnes-morales",
    sourcesEnrichissement: [SourceEnrichissement.PARCELLES_PERSONNES_MORALES],
    champsRecuperes: [
      "Catégorie du propriétaire de chaque parcelle du site détenue par une personne morale " +
        "(État, collectivité, établissement public, société HLM, société d'économie mixte, " +
        "société ou association privée, copropriété ou bien non délimité), lue dans la " +
        "situation au 1er janvier publiée chaque année (base `raw_parcelles_personnes_morales`, " +
        "une ligne par commune). Ni la dénomination ni le SIREN du propriétaire ne sont conservés",
    ],
    traitementAlgo:
      "Aucun : la donnée n'entre ni dans le calcul de mutabilité ni dans la fiabilité. Elle " +
      "présélectionne le critère saisi « Type de propriétaire », que l'utilisateur confirme ou " +
      "corrige. Les biens des particuliers, des sociétés unipersonnelles et des entrepreneurs " +
      "individuels ne figurent pas dans le fichier : dès qu'une parcelle du site en est " +
      "absente, rien n'est présélectionné. Un office public de l'habitat est proposé en « Public », " +
      "une société HLM en « Privé », une " +
      "société d'économie mixte en « Mixte » (ADR-0063).",
  },
];

/** Critères d'évaluation (avec poids) alimentés par une source, dérivés du registre autoritaire */
export function getCriteresPourSource(source: SourceDonnees): CritereMetadata[] {
  return CRITERES_METADATA_LIST.filter(
    (critere) =>
      critere.saisie === "AUTOMATIQUE" &&
      critere.source !== undefined &&
      source.sourcesEnrichissement.includes(critere.source),
  );
}

/** Critères saisis manuellement par l'utilisateur (non issus d'une source externe) */
export function getCriteresManuels(): CritereMetadata[] {
  return CRITERES_METADATA_LIST.filter((critere) => critere.saisie === "MANUELLE");
}
