export const API_CARTO_BASE_URL = "https://apicarto.ign.fr/api";
export const API_CARTO_NATURE_DOC_URL = "https://apicarto.ign.fr/api/doc/nature";
export const API_CARTO_NATURE_TIMEOUT_MS = 10000;

// Routes du module Nature interrogées par l'enrichissement, sondées une à une par le monitoring.
// La spec fait foi (https://apicarto.ign.fr/api/doc/nature.yml) : une route absente répond 404.
export const ROUTES_API_CARTO_NATURE = {
  natura2000Habitats: "/nature/natura-habitat",
  natura2000Oiseaux: "/nature/natura-oiseaux",
  znieff1: "/nature/znieff1",
  znieff2: "/nature/znieff2",
  parcNaturelRegional: "/nature/pnr",
  // « rnn » couvre les réserves naturelles hors Corse, « rnc » celles de Corse
  reservesNaturelles: "/nature/rnn",
  reservesNaturellesCorse: "/nature/rnc",
} as const;

export type RouteApiCartoNature =
  (typeof ROUTES_API_CARTO_NATURE)[keyof typeof ROUTES_API_CARTO_NATURE];

export const LIBELLES_ROUTES_API_CARTO_NATURE: Record<RouteApiCartoNature, string> = {
  "/nature/natura-habitat": "Natura 2000, directive Habitats",
  "/nature/natura-oiseaux": "Natura 2000, directive Oiseaux",
  "/nature/znieff1": "ZNIEFF de type 1",
  "/nature/znieff2": "ZNIEFF de type 2",
  "/nature/pnr": "Parcs naturels régionaux",
  "/nature/rnn": "Réserves naturelles hors Corse",
  "/nature/rnc": "Réserves naturelles de Corse",
};
