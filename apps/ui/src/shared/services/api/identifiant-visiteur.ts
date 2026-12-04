import { ajouterMois, DUREE_VIE_IDENTIFIANT_VISITEUR_MOIS } from "@mutafriches/shared-types";
import { STORAGE_KEYS } from "../../config/storage-keys.config";

export interface StockageCleValeur {
  getItem(cle: string): string | null;
  setItem(cle: string, valeur: string): void;
}

// Un identifiant sans date a été créé au plus tôt à la mise en production de l'ADR-0018 :
// le dater ainsi borne sa durée de vie sans le renouveler pour tout le monde le même jour.
export const DATE_PREMIERS_IDENTIFIANTS_VISITEURS = "2026-06-24T00:00:00.000Z";

function lireDate(valeur: string | null): Date | undefined {
  if (!valeur) return undefined;
  const date = new Date(valeur);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

// Renouvelle l'identifiant 13 mois après sa création, jamais à chaque visite (CNIL, ADR-0057).
export function lireOuCreerIdentifiantVisiteur(
  stockage: StockageCleValeur,
  maintenant: Date,
  genererIdentifiant: () => string,
): string {
  const existant = stockage.getItem(STORAGE_KEYS.VISITOR_ID);
  const dateStockee = lireDate(stockage.getItem(STORAGE_KEYS.VISITOR_ID_CREE_LE));
  const creeLe = dateStockee ?? new Date(DATE_PREMIERS_IDENTIFIANTS_VISITEURS);

  const encoreValide =
    creeLe <= maintenant && maintenant < ajouterMois(creeLe, DUREE_VIE_IDENTIFIANT_VISITEUR_MOIS);

  if (existant && encoreValide) {
    if (!dateStockee) {
      stockage.setItem(STORAGE_KEYS.VISITOR_ID_CREE_LE, creeLe.toISOString());
    }
    return existant;
  }

  const nouveau = genererIdentifiant();
  stockage.setItem(STORAGE_KEYS.VISITOR_ID, nouveau);
  stockage.setItem(STORAGE_KEYS.VISITOR_ID_CREE_LE, maintenant.toISOString());
  return nouveau;
}
