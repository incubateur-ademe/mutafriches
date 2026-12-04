// Commandes `_paq` et URL envoyées à Matomo, en fonctions pures pour être testées.

export type CommandeMatomo = [string, ...unknown[]];

// Seuls ces paramètres partent avec l'URL : jamais `callbackUrl`, `integrator` ni un identifiant.
const PARAMETRES_SUIVIS = new Set(["onglet", "vue"]);
// Paramètres de campagne lus nativement par Matomo
const PREFIXES_CAMPAGNE = ["mtm_", "pk_"];

function estParametreSuivi(cle: string): boolean {
  return PARAMETRES_SUIVIS.has(cle) || PREFIXES_CAMPAGNE.some((prefixe) => cle.startsWith(prefixe));
}

export function construireUrlSuivie(origine: string, chemin: string, recherche: string): string {
  const parametres = new URLSearchParams(recherche);
  const conserves = new URLSearchParams();
  parametres.forEach((valeur, cle) => {
    if (estParametreSuivi(cle)) conserves.append(cle, valeur);
  });
  const requete = conserves.toString();
  return `${origine}${chemin}${requete ? `?${requete}` : ""}`;
}

// À pousser avant la première page vue : sinon elle partirait avec un cookie, ou sans site.
export function commandesInitialisation(url: string, siteId: string): CommandeMatomo[] {
  return [
    ["disableCookies"],
    ["setTrackerUrl", `${url}matomo.php`],
    ["setSiteId", siteId],
    ["enableLinkTracking"],
  ];
}

export function commandesPageVue(urlSuivie: string): CommandeMatomo[] {
  return [["setCustomUrl", urlSuivie], ["trackPageView"]];
}
