// Au-delà, le DTO d'événement refuse la requête : l'événement disparaît sans erreur visible.
const LONGUEUR_MAX_CAMPAGNE = 100;

// Campagne d'un lien, enregistrée dans `ref` (lue par Metabase). `mtm_campaign`, natif de
// Matomo, sert de repli : un seul paramètre alimente alors les deux outils. `ref` l'emporte,
// pour que les liens déjà diffusés gardent leur campagne.
export function lireCampagne(parametres: URLSearchParams): string | null {
  const campagne = parametres.get("ref") || parametres.get("mtm_campaign");

  return campagne ? campagne.slice(0, LONGUEUR_MAX_CAMPAGNE) : null;
}
