// Wrapper maison autour de window._paq, sans bibliothèque tierce (ADR-0058).
import { commandesInitialisation, commandesPageVue, type CommandeMatomo } from "./matomo.utils";

declare global {
  interface Window {
    _paq?: CommandeMatomo[];
  }
}

let initialise = false;

// `_paq` est une file : les commandes poussées avant le chargement de matomo.js sont rejouées.
function envoyer(commandes: CommandeMatomo[]): void {
  try {
    window._paq = window._paq ?? [];
    for (const commande of commandes) window._paq.push(commande);
  } catch (erreur) {
    console.warn("[Mutafriches matomo] envoi impossible", erreur);
  }
}

// Garde de module : StrictMode rejoue les effets en développement.
export function initialiserMatomo(url: string, siteId: string): void {
  if (initialise) return;
  initialise = true;

  envoyer(commandesInitialisation(url, siteId));

  try {
    const script = document.createElement("script");
    script.async = true;
    script.src = `${url}matomo.js`;
    document.head.appendChild(script);
  } catch (erreur) {
    console.warn("[Mutafriches matomo] chargement de matomo.js impossible", erreur);
  }
}

export function suivrePageVue(urlSuivie: string): void {
  envoyer(commandesPageVue(urlSuivie));
}
