// Préfixes servis par l'API : le repli SPA ne doit pas les intercepter.
const PREFIXES_API = ["/api", "/enrichissement", "/evaluation", "/evenements", "/health"];

// Pages de l'UI dont l'adresse est aussi une route d'API en POST seulement.
const PAGES_UI_SUR_ROUTE_API = ["/enrichissement"];

// Vrai si la requête doit recevoir index.html. Sans l'exception des pages UI, recharger
// /enrichissement répondait « Cannot GET /enrichissement ».
export function doitServirIndexSpa(methode: string, chemin: string): boolean {
  const cheminNormalise = chemin.length > 1 ? chemin.replace(/\/+$/, "") : chemin;

  if (methode === "GET" && PAGES_UI_SUR_ROUTE_API.includes(cheminNormalise)) {
    return true;
  }

  const estRouteApi = PREFIXES_API.some((prefixe) => chemin.startsWith(prefixe));
  return !estRouteApi && !chemin.includes(".");
}
