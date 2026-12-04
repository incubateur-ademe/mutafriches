// Mesure d'audience Matomo (stats.beta.gouv.fr), sans cookie, trafic seulement (ADR-0058).
// Variables figées au build : en changer impose un redéploiement. Aucun secret ici.

export interface VariablesMatomo {
  VITE_MATOMO_URL?: string;
  VITE_MATOMO_SITE_ID?: string;
  VITE_DEBUG_MATOMO?: string;
}

export interface MatomoConfig {
  // Base de l'instance, barre finale comprise
  url: string;
  siteId: string;
  // Envoi réel : build de production, variables complètes et debug inactif
  actif: boolean;
  // Trace les pages vues en console sans rien envoyer
  debug: boolean;
}

const SITE_ID_VALIDE = /^\d+$/;

function nonVide(valeur: string | undefined): string | undefined {
  const nettoyee = valeur?.trim();
  return nettoyee ? nettoyee : undefined;
}

function normaliserUrl(brute: string): string | null {
  try {
    const url = new URL(brute);
    if (url.protocol !== "https:") return null;
    return url.href.endsWith("/") ? url.href : `${url.href}/`;
  } catch {
    return null;
  }
}

// Pure pour être testée : une configuration invalide désactive Matomo sans jamais lever.
export function lireConfigMatomo(variables: VariablesMatomo, estProduction: boolean): MatomoConfig {
  const debug = variables.VITE_DEBUG_MATOMO === "true";
  const urlBrute = nonVide(variables.VITE_MATOMO_URL);
  const siteId = nonVide(variables.VITE_MATOMO_SITE_ID);
  const desactive: MatomoConfig = { url: "", siteId: "", actif: false, debug };

  // Cas normal en développement et en preprod : rien de configuré
  if (!urlBrute || !siteId) return desactive;

  const url = normaliserUrl(urlBrute);
  if (!url || !SITE_ID_VALIDE.test(siteId)) {
    console.warn("[Mutafriches matomo] configuration invalide, mesure d'audience désactivée", {
      VITE_MATOMO_URL: urlBrute,
      VITE_MATOMO_SITE_ID: siteId,
    });
    return desactive;
  }

  return { url, siteId, actif: estProduction && !debug, debug };
}

export const MATOMO_CONFIG: MatomoConfig = lireConfigMatomo(import.meta.env, import.meta.env.PROD);
