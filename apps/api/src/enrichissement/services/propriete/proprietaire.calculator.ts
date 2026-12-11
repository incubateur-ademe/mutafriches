import { TypeProprietaire } from "@mutafriches/shared-types";

// Classement des parcelles du fichier DGFiP des personnes morales (ADR-0063).

/**
 * Catégorie de propriétaire d'une parcelle, telle que stockée dans le référentiel :
 * P public (offices publics de l'habitat compris), V personne morale privée, H société HLM,
 * S société d'économie mixte,
 * C copropriété ou bien non délimité, M plusieurs catégories.
 */
export const CATEGORIES_PROPRIETAIRE = ["P", "V", "H", "S", "C", "M"] as const;
export type CategorieProprietaire = (typeof CATEGORIES_PROPRIETAIRE)[number];

/** Un titulaire de droit sur une parcelle, lu dans le fichier DGFiP */
export interface TitulaireDroit {
  /** Première lettre du « Code droit » (P propriétaire, U usufruitier, G gérant…) */
  codeDroit: string;
  /** Premier chiffre du « Groupe personne » (0 non remarquable, 1 État, 4 commune…) */
  groupe: string;
  /** Catégorie juridique INSEE sur 4 chiffres */
  formeJuridique: string;
  /** Propriétaire fictif d'un bien non délimité (« PROPRIETAIRES DU BND … ») */
  bienNonDelimite: boolean;
}

// Propriétaire, nu-propriétaire, bailleur (à construction, à réhabilitation), foncier, La Poste
const DROITS_DE_PROPRIETE = new Set(["P", "N", "B", "V", "F", "X"]);
const DROIT_SYNDIC = "S";

const GROUPE_COPROPRIETAIRES = "7";
const GROUPE_HLM = "5";
const GROUPE_SEM = "6";
// État, région, département, commune, établissements publics et organismes associés
const GROUPES_PUBLICS = new Set(["1", "2", "3", "4", "9"]);

const FORME_SYNDICAT_COPROPRIETE = "9110";
// SA d'économie mixte, rangées par la DGFiP parmi les personnes « non remarquables »
const FORMES_SEM = new Set(["5415", "5515", "5615"]);

const TYPE_PAR_CATEGORIE: Record<CategorieProprietaire, TypeProprietaire> = {
  P: TypeProprietaire.PUBLIC,
  V: TypeProprietaire.PRIVE,
  // Société HLM : société de droit privé, saisie « Privé » par les utilisateurs (ADR-0063)
  H: TypeProprietaire.PRIVE,
  S: TypeProprietaire.MIXTE,
  C: TypeProprietaire.COPRO_INDIVISION,
  M: TypeProprietaire.MIXTE,
};

export class ProprietaireCalculator {
  static classerTitulaire(titulaire: TitulaireDroit): CategorieProprietaire {
    const { groupe, formeJuridique } = titulaire;

    if (
      titulaire.bienNonDelimite ||
      groupe === GROUPE_COPROPRIETAIRES ||
      formeJuridique === FORME_SYNDICAT_COPROPRIETE
    ) {
      return "C";
    }
    // 4xxx = droit public soumis au droit commercial, 7xxx = droit administratif
    const formePublique = /^[47]/.test(formeJuridique);

    // Un office public de l'habitat est un établissement public ; H ne garde que les sociétés HLM
    if (groupe === GROUPE_HLM) return formePublique ? "P" : "H";
    if (groupe === GROUPE_SEM || FORMES_SEM.has(formeJuridique)) return "S";
    // Le groupe ne suffit pas : EPCI (7348) et EPIC (4110) sont rangés en « non remarquable »
    if (GROUPES_PUBLICS.has(groupe) || formePublique) return "P";
    return "V";
  }

  /**
   * Catégorie d'une parcelle d'après ses titulaires, ou `null` si aucune personne morale n'en
   * est propriétaire (gérant, usufruitier, emphytéote seuls : le propriétaire est un particulier).
   */
  static classerParcelle(titulaires: readonly TitulaireDroit[]): CategorieProprietaire | null {
    if (titulaires.some((t) => t.codeDroit === DROIT_SYNDIC)) return "C";

    const categories = new Set(
      titulaires
        .filter((t) => DROITS_DE_PROPRIETE.has(t.codeDroit))
        .map((t) => ProprietaireCalculator.classerTitulaire(t)),
    );

    if (categories.size === 0) return null;
    if (categories.has("C")) return "C";
    return categories.size === 1 ? ([...categories][0] as CategorieProprietaire) : "M";
  }

  static versTypeProprietaire(categorie: CategorieProprietaire): TypeProprietaire {
    return TYPE_PAR_CATEGORIE[categorie];
  }

  /**
   * Type présumé d'un site d'après la catégorie de chacune de ses parcelles (`null` = parcelle
   * absente du fichier). Une seule parcelle sans personne morale suffit à ne rien présumer :
   * son propriétaire est sans doute un particulier, que le fichier ne décrit pas.
   */
  static agregerSite(
    categories: readonly (CategorieProprietaire | null)[],
  ): TypeProprietaire | null {
    if (categories.length === 0 || categories.includes(null)) return null;

    const types = new Set(
      categories.map((c) =>
        ProprietaireCalculator.versTypeProprietaire(c as CategorieProprietaire),
      ),
    );

    return types.size === 1 ? ([...types][0] as TypeProprietaire) : TypeProprietaire.MIXTE;
  }
}
