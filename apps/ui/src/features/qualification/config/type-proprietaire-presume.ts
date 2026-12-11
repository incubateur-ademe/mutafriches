import { TypeProprietaire } from "@mutafriches/shared-types";
import { SITE_FIELDS } from "./fields/site.fields";

// Type présumé par le fichier DGFiP des personnes morales (ADR-0063) : il se propose, sans
// jamais remplacer la réponse de l'utilisateur.

const SOURCE = "le fichier des personnes morales de la DGFiP";

export const TOOLTIP_TYPE_PROPRIETAIRE_PRESELECTIONNE =
  "Si une valeur est présélectionnée, elle provient du fichier des parcelles des personnes " +
  "morales de la DGFiP (situation au 1er janvier) : vérifiez-la.";

function libelle(type: TypeProprietaire): string | undefined {
  return SITE_FIELDS.typeProprietaire.options.find((option) => option.value === type)?.label;
}

/** Mention sous le champ pré-rempli de l'étape 1, tant que sa valeur est celle du fichier */
export function mentionTypePreRempli(
  presume: TypeProprietaire | null | undefined,
  valeur: string,
): string | undefined {
  if (!presume || valeur !== presume) return undefined;
  return `Pré-rempli d'après ${SOURCE}. À vérifier.`;
}

/** Mention sous le champ encore vide des pages partenaires, où rien n'est pré-rempli */
export function mentionTypePresume(
  presume: TypeProprietaire | null | undefined,
  valeur: string,
): string | undefined {
  const nom = presume ? libelle(presume) : undefined;
  if (!nom || valeur) return undefined;
  return `D'après ${SOURCE} : ${nom}. À vérifier.`;
}
