/**
 * Registre statique des sondes du monitoring des APIs externes : une sonde par route appelée
 * par un adapter d'enrichissement, pas une par API (ADR-0062). Le garde-fou
 * `api-monitoring.config.spec.ts` casse si un adapter appelle une route sans sonde.
 *
 * Politique de scoring (cf api-monitoring.service.ts) :
 * - status HTTP 2xx, corps conforme à `reponseAttendue`, temps < 2000 ms → "up"
 * - status HTTP 2xx, corps conforme, temps ≥ 2000 ms → "slow"
 * - status HTTP 4xx ou 5xx, corps non conforme, timeout ou erreur réseau → "down"
 *
 * Chaque sonde doit donc répondre 2xx quand la source fonctionne : reprendre les paramètres de
 * l'adapter et choisir un point de test qui a un résultat si la route répond 404 ou un corps
 * vide faute de résultat (cas de /old et de /rga).
 *
 * Une sonde `down` en production ouvre une issue GitHub (workflow `api-monitoring.yml`).
 */
import {
  API_CARTO_BASE_URL,
  API_CARTO_NATURE_DOC_URL,
  LIBELLES_ROUTES_API_CARTO_NATURE,
  ROUTES_API_CARTO_NATURE,
} from "../enrichissement/adapters/api-carto/nature/api-carto-nature.constants";

export interface ApiMonitoringEntry {
  key: string;
  name: string;
  category: string;
  description: string;
  docUrl: string;
  adapterFile: string;
  baseUrl: string;
  healthCheckMethod: "GET" | "POST";
  healthCheckUrl: string;
  /** Payload JSON pour les health-checks POST (ex: API Carto Nature) */
  healthCheckPayload?: Record<string, unknown>;
  /** Forme minimale du corps lu par l'adapter : un tableau, ou un objet portant cette clé */
  reponseAttendue: "tableau" | { cle: string };
}

const GEORISQUES_BASE = "https://www.georisques.gouv.fr/api/v1";
const APICARTO_BASE = API_CARTO_BASE_URL;
const ENEDIS_BASE = "https://opendata.enedis.fr/data-fair/api/v1/datasets";
const GEOPF_WFS_BASE = "https://data.geopf.fr/wfs";
const GEORISQUES_DOC = "https://www.georisques.gouv.fr/doc-api";
const ADAPTERS = "apps/api/src/enrichissement/adapters";

// Point de référence pour les checks géographiques : centroïde de Paris (75056)
const TEST_LONGITUDE = 2.3522;
const TEST_LATITUDE = 48.8566;
const TEST_LATLON = `${TEST_LONGITUDE},${TEST_LATITUDE}`;
// Point exposé au retrait-gonflement des argiles et soumis à une obligation légale de
// débroussaillement (Langlade, Gard) : /rga et /old ne renvoient rien d'exploitable à Paris
const TEST_LATLON_LANGLADE = "4.254,43.8";
// Parcelle 49020000AK0118 (Beaucouzé)
const TEST_PARCELLE = "code_insee=49020&section=AK&numero=0118&source_ign=PCI";

// Sonde GéoRisques : par point comme les adapters, sauf `query` explicite
function geoRisquesEntry(opts: {
  key: string;
  name: string;
  endpoint: string;
  description: string;
  adapterFile: string;
  query?: string;
  reponseAttendue?: ApiMonitoringEntry["reponseAttendue"];
}): ApiMonitoringEntry {
  return {
    key: opts.key,
    name: `GéoRisques — ${opts.name}`,
    category: "Risques",
    description: opts.description,
    docUrl: GEORISQUES_DOC,
    adapterFile: `${ADAPTERS}/georisques/${opts.adapterFile}`,
    baseUrl: GEORISQUES_BASE,
    healthCheckMethod: "GET",
    healthCheckUrl: `${GEORISQUES_BASE}${opts.endpoint}?${opts.query ?? `latlon=${TEST_LATLON}`}`,
    reponseAttendue: opts.reponseAttendue ?? { cle: "data" },
  };
}

// Sonde API Carto par intersection : même corps `{ geom }` que les adapters
function apiCartoEntry(opts: {
  key: string;
  name: string;
  category: string;
  endpoint: string;
  description: string;
  docUrl: string;
  adapterFile: string;
}): ApiMonitoringEntry {
  return {
    key: opts.key,
    name: opts.name,
    category: opts.category,
    description: opts.description,
    docUrl: opts.docUrl,
    adapterFile: `${ADAPTERS}/api-carto/${opts.adapterFile}`,
    baseUrl: APICARTO_BASE,
    healthCheckMethod: "POST",
    healthCheckUrl: `${APICARTO_BASE}${opts.endpoint}`,
    healthCheckPayload: {
      geom: { type: "Point", coordinates: [TEST_LONGITUDE, TEST_LATITUDE] },
    },
    reponseAttendue: { cle: "features" },
  };
}

// Une sonde par route du module Nature : l'adapter les interroge toutes, et le retrait d'une
// seule fausse le zonage environnemental sans toucher les autres. Hors zone, la route répond
// 200 avec une collection vide : un 404 ne peut venir que d'une route retirée.
function apiCartoNatureEntries(): ApiMonitoringEntry[] {
  return Object.values(ROUTES_API_CARTO_NATURE).map((route) =>
    apiCartoEntry({
      key: `apicarto${route.replace(/\//g, "-")}`,
      name: `API Carto Nature — ${LIBELLES_ROUTES_API_CARTO_NATURE[route]}`,
      category: "Environnement",
      endpoint: route,
      description: `${LIBELLES_ROUTES_API_CARTO_NATURE[route]} (zonage environnemental)`,
      docUrl: API_CARTO_NATURE_DOC_URL,
      adapterFile: "nature/api-carto-nature.service.ts",
    }),
  );
}

function gpuEntry(opts: {
  key: string;
  name: string;
  endpoint: string;
  description: string;
}): ApiMonitoringEntry {
  return apiCartoEntry({
    ...opts,
    name: `API Carto GPU — ${opts.name}`,
    category: "Urbanisme",
    docUrl: "https://apicarto.ign.fr/api/doc/gpu",
    adapterFile: "gpu/api-carto-gpu.service.ts",
  });
}

function enedisEntry(opts: {
  key: string;
  name: string;
  dataset: string;
  description: string;
}): ApiMonitoringEntry {
  return {
    key: opts.key,
    name: `Enedis — ${opts.name}`,
    category: "Énergie",
    description: opts.description,
    docUrl: `https://opendata.enedis.fr/datasets/${opts.dataset}`,
    adapterFile: `${ADAPTERS}/enedis/enedis.service.ts`,
    baseUrl: ENEDIS_BASE,
    healthCheckMethod: "GET",
    healthCheckUrl: `${ENEDIS_BASE}/${opts.dataset}/lines?size=1`,
    reponseAttendue: { cle: "results" },
  };
}

// Sonde d'une couche WFS : un objet suffit à prouver que la couche existe et se lit en JSON
function coucheWfs(typename: string, proprietes: string): string {
  return (
    `SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=${typename}` +
    `&OUTPUTFORMAT=application/json&PROPERTYNAME=${proprietes}&COUNT=1`
  );
}

export const API_MONITORING_ENTRIES: readonly ApiMonitoringEntry[] = [
  {
    key: "cadastre-ign",
    name: "IGN Cadastre — Parcelle",
    category: "Cadastre",
    description: "Géométrie et surface des parcelles cadastrales",
    docUrl: "https://apicarto.ign.fr/api/doc/cadastre",
    adapterFile: `${ADAPTERS}/cadastre/cadastre.service.ts`,
    baseUrl: `${APICARTO_BASE}/cadastre`,
    healthCheckMethod: "GET",
    healthCheckUrl: `${APICARTO_BASE}/cadastre/parcelle?${TEST_PARCELLE}`,
    reponseAttendue: { cle: "features" },
  },
  {
    key: "cadastre-ign-localisant",
    name: "IGN Cadastre — Localisant",
    category: "Cadastre",
    description: "Point de repli quand la géométrie de la parcelle manque",
    docUrl: "https://apicarto.ign.fr/api/doc/cadastre",
    adapterFile: `${ADAPTERS}/cadastre/cadastre.service.ts`,
    baseUrl: `${APICARTO_BASE}/cadastre`,
    healthCheckMethod: "GET",
    healthCheckUrl: `${APICARTO_BASE}/cadastre/localisant?${TEST_PARCELLE}`,
    reponseAttendue: { cle: "features" },
  },
  {
    // Un seul appel par cycle : le quota BDNB est de 10 000 appels par mois et par IP
    key: "bdnb",
    name: "BDNB",
    category: "Bâti",
    description: "Base de Données Nationale du Bâtiment (surface bâtie, hauteur, usage)",
    docUrl: "https://api-portail.bdnb.io/",
    adapterFile: `${ADAPTERS}/bdnb/bdnb.service.ts`,
    baseUrl: "https://api.bdnb.io/v1/bdnb",
    healthCheckMethod: "GET",
    healthCheckUrl:
      "https://api.bdnb.io/v1/bdnb/donnees/batiment_groupe_complet/parcelle?parcelle_id=eq.750560000AB0001&limit=1",
    reponseAttendue: "tableau",
  },
  enedisEntry({
    key: "enedis",
    name: "Postes électriques",
    dataset: "poste-electrique",
    description: "Distance aux postes électriques (raccordement HTA)",
  }),
  enedisEntry({
    key: "enedis-reseau-bt",
    name: "Lignes BT aériennes",
    dataset: "reseau-bt",
    description: "Distance au réseau basse tension aérien",
  }),
  enedisEntry({
    key: "enedis-reseau-souterrain-bt",
    name: "Lignes BT souterraines",
    dataset: "reseau-souterrain-bt",
    description: "Distance au réseau basse tension souterrain",
  }),
  geoRisquesEntry({
    key: "georisques-rga",
    name: "RGA",
    endpoint: "/rga",
    description: "Retrait-gonflement des argiles",
    adapterFile: "rga/rga.service.ts",
    // /rga répond un corps vide hors zone exposée
    query: `latlon=${TEST_LATLON_LANGLADE}`,
    reponseAttendue: { cle: "codeExposition" },
  }),
  geoRisquesEntry({
    key: "georisques-catnat",
    name: "CATNAT",
    endpoint: "/gaspar/catnat",
    description: "Catastrophes naturelles historiques",
    adapterFile: "catnat/catnat.service.ts",
  }),
  geoRisquesEntry({
    key: "georisques-tri",
    name: "TRI",
    endpoint: "/gaspar/tri",
    description: "Territoires à risque important d'inondation",
    adapterFile: "tri/tri.service.ts",
  }),
  geoRisquesEntry({
    key: "georisques-tri-zonage",
    name: "TRI Zonage",
    endpoint: "/tri_zonage",
    description: "Zonage d'inondation",
    adapterFile: "tri-zonage/tri-zonage.service.ts",
  }),
  geoRisquesEntry({
    key: "georisques-mvt",
    name: "Mouvements de terrain",
    endpoint: "/mvt",
    description: "Glissements, affaissements, éboulements",
    adapterFile: "mvt/mvt.service.ts",
  }),
  geoRisquesEntry({
    key: "georisques-sismique",
    name: "Zonage sismique",
    endpoint: "/zonage_sismique",
    description: "Classes sismiques (1 à 5)",
    adapterFile: "zonage-sismique/zonage-sismique.service.ts",
  }),
  geoRisquesEntry({
    key: "georisques-cavites",
    name: "Cavités",
    endpoint: "/cavites",
    description: "Cavités naturelles et anciennes mines",
    adapterFile: "cavites/cavites.service.ts",
  }),
  geoRisquesEntry({
    key: "georisques-old",
    name: "OLD",
    endpoint: "/old",
    description: "Obligations légales de débroussaillement",
    adapterFile: "old/old.service.ts",
    // /old répond 404 hors zone d'obligation : Paris n'en a pas, Langlade (30138) oui
    query: `latlon=${TEST_LATLON_LANGLADE}`,
    reponseAttendue: "tableau",
  }),
  geoRisquesEntry({
    key: "georisques-sis",
    name: "SIS",
    endpoint: "/ssp/conclusions_sis",
    description: "Secteurs d'information sur les sols (pollution)",
    adapterFile: "sis/sis.service.ts",
    query: `latlon=${TEST_LATLON}&rayon=1000`,
  }),
  geoRisquesEntry({
    key: "georisques-casias",
    name: "CASIAS",
    endpoint: "/ssp/casias",
    description: "Anciens sites industriels et activités de service (pollution)",
    adapterFile: "casias/casias.service.ts",
  }),
  geoRisquesEntry({
    key: "georisques-icpe",
    name: "ICPE",
    endpoint: "/installations_classees",
    description: "Installations classées pour la protection de l'environnement",
    adapterFile: "icpe/icpe.service.ts",
    query: `latlon=${TEST_LATLON}&rayon=1000&page_size=10`,
  }),
  geoRisquesEntry({
    key: "georisques-azi",
    name: "AZI",
    endpoint: "/gaspar/azi",
    description: "Atlas des zones inondables",
    adapterFile: "azi/azi.service.ts",
  }),
  geoRisquesEntry({
    key: "georisques-papi",
    name: "PAPI",
    endpoint: "/gaspar/papi",
    description: "Programmes d'actions de prévention des inondations",
    adapterFile: "papi/papi.service.ts",
  }),
  ...(
    [
      ["pprn", "/gaspar/pprn", "naturels"],
      ["pprt", "/gaspar/pprt", "technologiques"],
      ["pprm", "/gaspar/pprm", "miniers"],
    ] as const
  ).map(([famille, endpoint, libelle]) =>
    geoRisquesEntry({
      key: `georisques-${famille}`,
      name: famille.toUpperCase(),
      endpoint,
      description: `Plans de prévention des risques ${libelle}`,
      adapterFile: "ppr/ppr.service.ts",
      query: `longitude=${TEST_LONGITUDE}&latitude=${TEST_LATITUDE}`,
      reponseAttendue: { cle: "content" },
    }),
  ),
  ...apiCartoNatureEntries(),
  {
    key: "apicarto-gpu-municipality",
    name: "API Carto GPU — Commune",
    category: "Urbanisme",
    description: "Document d'urbanisme en vigueur sur la commune (RNU, PLU, carte communale)",
    docUrl: "https://apicarto.ign.fr/api/doc/gpu",
    adapterFile: `${ADAPTERS}/api-carto/gpu/api-carto-gpu.service.ts`,
    baseUrl: APICARTO_BASE,
    healthCheckMethod: "GET",
    healthCheckUrl: `${APICARTO_BASE}/gpu/municipality?insee=75056`,
    reponseAttendue: { cle: "features" },
  },
  gpuEntry({
    key: "apicarto-gpu-zone-urba",
    name: "Zones du PLU",
    endpoint: "/gpu/zone-urba",
    description: "Zonage réglementaire des plans locaux d'urbanisme",
  }),
  gpuEntry({
    key: "apicarto-gpu-secteur-cc",
    name: "Secteurs de carte communale",
    endpoint: "/gpu/secteur-cc",
    description: "Zonage réglementaire des cartes communales",
  }),
  gpuEntry({
    key: "apicarto-gpu-servitudes",
    name: "Servitudes patrimoniales",
    // La catégorie (AC1, AC2, AC4) filtre une même route : une seule sonde
    endpoint: "/gpu/assiette-sup-s?categorie=AC1",
    description: "Monuments historiques, sites classés et sites patrimoniaux remarquables",
  }),
  {
    key: "ign-wfs-bdtopo",
    name: "IGN BD TOPO — Tronçons de route",
    category: "Transport",
    description: "Tronçons autoroutiers et bretelles (accès autoroutiers)",
    docUrl: "https://geoservices.ign.fr/services-web-essentiels",
    adapterFile: `${ADAPTERS}/ign-wfs/ign-wfs.service.ts`,
    baseUrl: `${GEOPF_WFS_BASE}/ows`,
    healthCheckMethod: "GET",
    // Filtre spatial comme l'adapter : sans lui, la couche met plus de 5 s à répondre
    healthCheckUrl:
      `${GEOPF_WFS_BASE}/ows?${coucheWfs("BDTOPO_V3:troncon_de_route", "nature")}&SRSNAME=EPSG:4326` +
      `&CQL_FILTER=${encodeURIComponent(`DWITHIN(geometrie,POINT(${TEST_LATITUDE} ${TEST_LONGITUDE}),1000,meters)`)}`,
    reponseAttendue: { cle: "features" },
  },
  {
    key: "ign-itineraire",
    name: "IGN — Calcul d'itinéraire",
    category: "Transport",
    description: "Distance par la route jusqu'à l'accès autoroutier le plus proche",
    docUrl: "https://geoservices.ign.fr/documentation/services/services-geoplateforme/itineraire",
    adapterFile: `${ADAPTERS}/ign-itineraire/ign-itineraire.service.ts`,
    baseUrl: "https://data.geopf.fr/navigation/itineraire",
    healthCheckMethod: "GET",
    healthCheckUrl:
      "https://data.geopf.fr/navigation/itineraire?resource=bdtopo-osrm&profile=car" +
      `&optimization=shortest&start=${TEST_LATLON}&end=2.3622,${TEST_LATITUDE}` +
      "&getSteps=false&distanceUnit=meter&geometryFormat=geojson",
    reponseAttendue: { cle: "distance" },
  },
  {
    key: "zaer-wfs",
    name: "IGN ZAER — Zones d'accélération",
    category: "Énergie",
    description: "Zones d'accélération des énergies renouvelables",
    docUrl:
      "https://www.data.gouv.fr/datasets/zones-d-acceleration-pour-l-implantation-d-energies-renouvelables/",
    adapterFile: `${ADAPTERS}/zaer-wfs/zaer-wfs.service.ts`,
    baseUrl: GEOPF_WFS_BASE,
    healthCheckMethod: "GET",
    healthCheckUrl: `${GEOPF_WFS_BASE}?${coucheWfs("zaer:zaer", "nom,filiere")}`,
    reponseAttendue: { cle: "features" },
  },
  {
    key: "zaer-wfs-exclusion",
    name: "IGN ZAER — Zones d'interdiction",
    category: "Énergie",
    description: "Zones où l'implantation d'énergies renouvelables est interdite (loi APER)",
    docUrl:
      "https://www.data.gouv.fr/datasets/zones-d-acceleration-pour-l-implantation-d-energies-renouvelables/",
    adapterFile: `${ADAPTERS}/zaer-wfs/zaer-wfs.service.ts`,
    baseUrl: GEOPF_WFS_BASE,
    healthCheckMethod: "GET",
    healthCheckUrl: `${GEOPF_WFS_BASE}?${coucheWfs(
      "OFB_INTERDICTION-ZAER-SAUF-TOITURE:zones_exclues_aires_acceleration_sauf_toiture",
      "code,zonage",
    )}`,
    reponseAttendue: { cle: "features" },
  },
  {
    key: "service-public-mairies",
    name: "API Service Public — Annuaire",
    category: "Mairies",
    description: "Coordonnées GPS officielles des mairies (centre-ville)",
    docUrl:
      "https://www.data.gouv.fr/dataservices/api-annuaire-de-ladministration-et-des-services-publics/",
    adapterFile: `${ADAPTERS}/service-public/service-public.service.ts`,
    baseUrl: "https://api-lannuaire.service-public.gouv.fr",
    healthCheckMethod: "GET",
    healthCheckUrl:
      "https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/records?limit=1",
    reponseAttendue: { cle: "results" },
  },
];
