import { resolveCodeInseeArrondissement } from "@mutafriches/shared-types";

/**
 * Extrait le code département depuis un identifiant cadastral (IDU).
 * Gère la métropole (2 chiffres), les DOM (97x, 3 chiffres) et la Corse (2A/2B).
 *
 * @example
 * extraireDepartement("490070000A0123") // "49"
 * extraireDepartement("2A0040000B0045") // "2A"
 * extraireDepartement("97416000EL0140") // "974"
 */
export function extraireDepartement(identifiant?: string): string {
  if (!identifiant || identifiant.length < 2) return "";
  if (/^97\d/.test(identifiant)) return identifiant.slice(0, 3);
  if (/^2[AB]/i.test(identifiant)) return identifiant.slice(0, 2).toUpperCase();
  return identifiant.slice(0, 2);
}

/**
 * Extrait le code INSEE de la commune depuis un identifiant cadastral (IDU) :
 * ses 5 premiers caractères, outre-mer compris, puis résolution des arrondissements
 * (Paris / Lyon / Marseille) via l'utilitaire partagé. Cohérent avec l'extraction backend.
 *
 * @example
 * extraireCodeInsee("49353000AC0628") // "49353"
 * extraireCodeInsee("2A0040000B0045") // "2A004"
 * extraireCodeInsee("97416000EL0140") // "97416" (La Réunion)
 * extraireCodeInsee("75113000AB0001") // "75056" (Paris)
 */
export function extraireCodeInsee(identifiant?: string): string {
  if (!identifiant || identifiant.length < 5) return "";
  const brut = identifiant.slice(0, 5).toUpperCase();
  return resolveCodeInseeArrondissement(brut).resolved;
}
