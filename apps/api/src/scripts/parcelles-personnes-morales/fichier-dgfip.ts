// Lecture des fichiers départementaux « parcelles des personnes morales » de la DGFiP (ADR-0063).

import {
  CategorieProprietaire,
  ProprietaireCalculator,
  TitulaireDroit,
} from "../../enrichissement/services/propriete/proprietaire.calculator";
import {
  decomposerIdentifiant,
  encoderCommune,
} from "../../enrichissement/services/propriete/parcelles-personnes-morales.codec";

const SEPARATEUR = ";";
const NOMBRE_COLONNES = 24;

// Colonnes lues, avec le début de leur intitulé : une mise en page modifiée doit faire échouer
const COLONNES = {
  departement: [0, "Département"],
  commune: [2, "Code Commune"],
  prefixe: [4, "Préfixe"],
  section: [5, "Section"],
  plan: [6, "N° plan"],
  codeDroit: [17, "Code droit"],
  numeroMajic: [18, "N° Majic"],
  groupe: [20, "Groupe personne"],
  formeJuridique: [21, "Forme juridique"],
  denomination: [23, "Dénomination"],
} as const;

const PREFIXE_BIEN_NON_DELIMITE = "PROPRIETAIRES DU BND";

export interface LigneParcelle {
  cleCommune: string;
  suffixe: string;
  numeroMajic: string;
  titulaire: TitulaireDroit;
}

function colonne(colonnes: string[], nom: keyof typeof COLONNES): string {
  return (colonnes[COLONNES[nom][0]] ?? "").trim();
}

export function verifierEnTete(ligne: string): void {
  // Retire le BOM éventuel d'un CSV UTF-8
  const sansBom = ligne.charCodeAt(0) === 0xfeff ? ligne.slice(1) : ligne;
  const colonnes = sansBom.split(SEPARATEUR);

  for (const [index, intitule] of Object.values(COLONNES)) {
    if (!(colonnes[index] ?? "").trim().startsWith(intitule)) {
      throw new Error(
        `En-tête inattendu : colonne ${index + 1} « ${colonnes[index] ?? ""} », ` +
          `« ${intitule} » attendu`,
      );
    }
  }
}

// `null` = ligne inexploitable (nombre de colonnes ou identifiant de parcelle invalide)
export function lireLigne(ligne: string): LigneParcelle | null {
  const colonnes = ligne.split(SEPARATEUR);
  if (colonnes.length !== NOMBRE_COLONNES) return null;

  // Outre-mer : la colonne vaut « 974 » et la commune « 401 », l'identifiant commence par 97401
  const departement = colonne(colonnes, "departement").slice(0, 2).padStart(2, "0");
  const identifiant = decomposerIdentifiant(
    departement +
      colonne(colonnes, "commune").padStart(3, "0") +
      (colonne(colonnes, "prefixe") || "000").padStart(3, "0") +
      colonne(colonnes, "section").padStart(2, "0") +
      colonne(colonnes, "plan").padStart(4, "0"),
  );
  if (!identifiant) return null;

  return {
    ...identifiant,
    numeroMajic: colonne(colonnes, "numeroMajic"),
    titulaire: {
      codeDroit: colonne(colonnes, "codeDroit").charAt(0),
      groupe: colonne(colonnes, "groupe").charAt(0),
      formeJuridique: colonne(colonnes, "formeJuridique"),
      bienNonDelimite: colonne(colonnes, "denomination").startsWith(PREFIXE_BIEN_NON_DELIMITE),
    },
  };
}

export interface BilanDepartement {
  lignes: number;
  lignesRejetees: number;
  parcelles: number;
  /** Parcelles sans personne morale propriétaire (gérant, usufruitier…), non conservées */
  parcellesEcartees: number;
}

// Agrège les lignes d'un fichier départemental : une parcelle y figure une fois par
// subdivision fiscale et par titulaire.
export class AgregateurDepartement {
  private readonly titulaires = new Map<string, Map<string, TitulaireDroit>>();
  private lignes = 0;
  private lignesRejetees = 0;

  ajouter(ligne: string): void {
    if (ligne.trim() === "") return;
    this.lignes++;

    const lue = lireLigne(ligne);
    if (!lue) {
      this.lignesRejetees++;
      return;
    }

    const cle = lue.cleCommune + lue.suffixe;
    const parcelle = this.titulaires.get(cle) ?? new Map<string, TitulaireDroit>();
    // Un même titulaire peut cumuler plusieurs droits sur la parcelle
    parcelle.set(`${lue.numeroMajic}|${lue.titulaire.codeDroit}`, lue.titulaire);
    this.titulaires.set(cle, parcelle);
  }

  terminer(): { communes: Map<string, string>; bilan: BilanDepartement } {
    const parCommune = new Map<string, Map<string, CategorieProprietaire>>();
    let parcellesEcartees = 0;

    for (const [cle, titulaires] of this.titulaires) {
      const categorie = ProprietaireCalculator.classerParcelle([...titulaires.values()]);
      if (categorie === null) {
        parcellesEcartees++;
        continue;
      }
      const cleCommune = cle.slice(0, 5);
      const parcelles = parCommune.get(cleCommune) ?? new Map<string, CategorieProprietaire>();
      parcelles.set(cle.slice(5), categorie);
      parCommune.set(cleCommune, parcelles);
    }

    const communes = new Map<string, string>();
    let parcelles = 0;
    for (const [cleCommune, contenu] of parCommune) {
      communes.set(cleCommune, encoderCommune(contenu));
      parcelles += contenu.size;
    }

    return {
      communes,
      bilan: {
        lignes: this.lignes,
        lignesRejetees: this.lignesRejetees,
        parcelles,
        parcellesEcartees,
      },
    };
  }
}
