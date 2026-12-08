/**
 * Constantes pour l'API GeoRisques
 */

/**
 * URL de base de l'API GeoRisques
 */
export const GEORISQUES_API_BASE_URL = "https://www.georisques.gouv.fr/api/v1";

/**
 * Endpoints spécifiques
 */
export const GEORISQUES_ENDPOINTS = {
  RGA: "/rga",
  CATNAT: "/gaspar/catnat",
  TRI_ZONAGE: "/tri_zonage",
  TRI: "/gaspar/tri",
  MVT: "/mvt",
  ZONAGE_SISMIQUE: "/zonage_sismique",
  CAVITES: "/cavites",
  OLD: "/old",
  SIS: "/ssp/conclusions_sis",
  CASIAS: "/ssp/casias",
  ICPE: "/installations_classees",
  AZI: "/gaspar/azi",
  PAPI: "/gaspar/papi",
  // La route unique /ppr a été retirée : une route par famille de plan
  PPRN: "/gaspar/pprn",
  PPRT: "/gaspar/pprt",
  PPRM: "/gaspar/pprm",
} as const;

/**
 * Rayons de recherche par défaut (en mètres)
 */
export const GEORISQUES_RAYONS_DEFAUT = {
  RGA: 0, // RGA ne nécessite pas de rayon (recherche par point)
  CATNAT: 1000, // 1 km pour catastrophes naturelles
  TRI_ZONAGE: 0, // TRI ne nécessite pas de rayon (recherche par point)
  MVT: 1000, // 1 km pour mouvements de terrain
  ZONAGE_SISMIQUE: 0, // Zonage sismique ne nécessite pas de rayon (recherche par point)
  CAVITES: 1000, // 1 km pour cavités
  OLD: 0, // OLD ne nécessite pas de rayon (recherche par point)
  SIS: 1000, // 1 km pour SIS (max 10000m autorisé par l'API)
  CASIAS: 100, // Seuil de signalement pollution, pas un rayon d'exploration (ADR-0056)
  ICPE: 1000, // 1 km pour ICPE (max 10000m autorisé par l'API)
  AZI: 1000, // 1 km pour AZI (max 10000m autorisé par l'API)
  PAPI: 1000, // 1 km pour PAPI (max 10000m autorisé par l'API)
  PPR: 0, // PPR ne nécessite pas de rayon (recherche par point dans le zonage réglementaire)
} as const;

/**
 * Nombre d'éléments récents à retourner par API
 */
export const GEORISQUES_NOMBRE_RESULTATS_RECENTS = {
  CATNAT: 5, // 5 dernières catastrophes
  MVT: 5, // 5 mouvements les plus proches
  CAVITES: 5, // 5 cavités les plus proches
  SIS: 5, // 5 SIS les plus proches
  CASIAS: 5, // 5 sites CASIAS (le total vient du champ `results`)
  ICPE: 5, // 5 ICPE les plus proches
} as const;

// L'API ne trie pas par distance : tout lire en une page pour ne manquer aucune fiche proche.
// 137 fiches à 1 km dans le centre de Marseille, 1000 acceptées par page (ADR-0059).
export const GEORISQUES_TAILLE_PAGE_ICPE = 1000;

/**
 * Sources de données GeoRisques
 */
export const GEORISQUES_SOURCES = {
  AZI: "GeoRisques - AZI",
  RGA: "GeoRisques - Retrait-Gonflement Argiles",
  CATNAT: "GeoRisques - Catastrophes Naturelles",
  TRI: "GeoRisques - TRI",
  TRI_ZONAGE: "GeoRisques - TRI Zonage Inondation",
  MVT: "GeoRisques - Mouvements de Terrain",
  ZONAGE_SISMIQUE: "GeoRisques - Zonage Sismique",
  CAVITES: "GeoRisques - Cavités Souterraines",
  OLD: "GeoRisques - Obligations Légales Débroussaillement",
  SIS: "GeoRisques - Secteurs d'Information sur les Sols",
  CASIAS: "GeoRisques - Anciens Sites Industriels et Activités de Service",
  ICPE: "GeoRisques - Installations Classées",
  PAPI: "GeoRisques - PAPI",
  PPR: "GeoRisques - PPR",
} as const;

/**
 * Timeout par défaut pour les appels API (ms)
 */
export const GEORISQUES_TIMEOUT_MS = 5000;
