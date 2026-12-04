// Monté une fois dans le routeur : charge Matomo puis compte une page vue à chaque navigation.
// Aucun événement ici : ils restent dans evenements_utilisateur, lus par Metabase (ADR-0058).
import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { isRunningInIframe } from "../iframe/iframeDetection";
import { MATOMO_CONFIG } from "./matomo.config";
import { initialiserMatomo, suivrePageVue } from "./matomo.client";
import { construireUrlSuivie } from "./matomo.utils";

export function Matomo(): null {
  const { pathname, search } = useLocation();
  const { actif, debug, url, siteId } = MATOMO_CONFIG;
  // Pas de mesure dans une iframe : le visiteur est sur le site de l'intégrateur
  const enIframe = useMemo(() => isRunningInIframe(), []);

  // Déclaré avant l'effet de page vue : l'initialisation doit précéder la première page vue
  useEffect(() => {
    if (actif && !enIframe) initialiserMatomo(url, siteId);
  }, [actif, enIframe, url, siteId]);

  useEffect(() => {
    if (enIframe || (!actif && !debug)) return;
    const urlSuivie = construireUrlSuivie(window.location.origin, pathname, search);
    if (debug) console.info("[Mutafriches matomo] page vue (non envoyée)", urlSuivie);
    if (actif) suivrePageVue(urlSuivie);
  }, [actif, debug, enIframe, pathname, search]);

  return null;
}
