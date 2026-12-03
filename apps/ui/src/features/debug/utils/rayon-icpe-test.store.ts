import {
  RAYON_ICPE_DEFAUT_METRES,
  estRayonIcpeTest,
  type RayonIcpeTest,
} from "@mutafriches/shared-types";
import { isDebugPanelEnabled } from "./debug.helpers";

const CLE_SESSION = "mutafriches:rayon-icpe-test";

// Choix du rayon ICPE d'essai, gardé le temps de l'onglet. Toujours la règle en vigueur
// quand les panneaux de test sont désactivés (production).
export function lireRayonIcpeTest(): RayonIcpeTest {
  if (!isDebugPanelEnabled()) return RAYON_ICPE_DEFAUT_METRES;

  try {
    const rayon = Number(window.sessionStorage.getItem(CLE_SESSION));
    return estRayonIcpeTest(rayon) ? rayon : RAYON_ICPE_DEFAUT_METRES;
  } catch {
    return RAYON_ICPE_DEFAUT_METRES;
  }
}

export function ecrireRayonIcpeTest(rayon: RayonIcpeTest): void {
  try {
    if (rayon === RAYON_ICPE_DEFAUT_METRES) {
      window.sessionStorage.removeItem(CLE_SESSION);
    } else {
      window.sessionStorage.setItem(CLE_SESSION, String(rayon));
    }
  } catch {
    // Stockage indisponible (navigation privée stricte) : le choix vaut pour la page courante
  }
}

export function estRayonIcpeDEssai(rayon: number | undefined): rayon is RayonIcpeTest {
  return rayon !== undefined && rayon !== RAYON_ICPE_DEFAUT_METRES && estRayonIcpeTest(rayon);
}

export function formaterRayonIcpe(rayon: number): string {
  return `${rayon.toLocaleString("fr-FR")} m`;
}
