// Plafonds CNIL d'une mesure d'audience exemptée de consentement (lignes directrices
// cookies du 17/09/2020, recommandation consolidée de janvier 2026). ADR-0057.

// Durée de vie de l'identifiant dans le navigateur, sans prolongation à chaque visite
export const DUREE_VIE_IDENTIFIANT_VISITEUR_MOIS = 13;

// Durée au-delà de laquelle l'identifiant est effacé des données en base
export const DUREE_CONSERVATION_IDENTIFIANT_VISITEUR_MOIS = 25;

// Le jour est ramené au dernier jour du mois cible (31 janvier + 1 mois = 28 ou 29 février).
export function ajouterMois(date: Date, mois: number): Date {
  const resultat = new Date(date.getTime());
  const jour = resultat.getUTCDate();
  resultat.setUTCDate(1);
  resultat.setUTCMonth(resultat.getUTCMonth() + mois);
  const dernierJourDuMois = new Date(
    Date.UTC(resultat.getUTCFullYear(), resultat.getUTCMonth() + 1, 0),
  ).getUTCDate();
  resultat.setUTCDate(Math.min(jour, dernierJourDuMois));
  return resultat;
}
