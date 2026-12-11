// Format du référentiel commité des parcelles des personnes morales (ADR-0063).
//
// Texte gzippé : une ligne d'en-tête JSON, puis une ligne « clé de commune <tab> parcelles »
// par commune, triées. Ni dénomination ni SIREN : seule la catégorie de propriétaire est gardée.

import {
  decoderCommune,
  estCleCommune,
} from "../../enrichissement/services/propriete/parcelles-personnes-morales.codec";

export const FORMAT_REFERENTIEL = 1;

// La DGFiP publie 101 fichiers départementaux : en dessous, une archive manque
export const MIN_DEPARTEMENTS_ATTENDUS = 100;

export interface EnTeteReferentiel {
  format: number;
  /** Année de la situation au 1er janvier décrite par le fichier DGFiP */
  millesime: number;
  departements: number;
  communes: number;
  parcelles: number;
}

export interface CommuneReferentiel {
  cleCommune: string;
  parcelles: string;
}

export interface Referentiel {
  enTete: EnTeteReferentiel;
  communes: CommuneReferentiel[];
}

export interface OptionsReferentiel {
  /** Accepte un fichier ne couvrant pas tous les départements (essais locaux) */
  partiel?: boolean;
}

function verifierCouverture(enTete: EnTeteReferentiel, options: OptionsReferentiel): void {
  if (!options.partiel && enTete.departements < MIN_DEPARTEMENTS_ATTENDUS) {
    throw new Error(
      `Référentiel incomplet : ${enTete.departements} départements, minimum attendu ` +
        `${MIN_DEPARTEMENTS_ATTENDUS} (--partiel pour un essai local)`,
    );
  }
}

// Trie les communes pour qu'une régénération sans changement produise un fichier identique
export function serialiserReferentiel(
  communes: ReadonlyMap<string, string>,
  millesime: number,
  departements: number,
  options: OptionsReferentiel = {},
): string {
  const cles = [...communes.keys()].sort();
  let parcelles = 0;

  const lignes = cles.map((cle) => {
    if (!estCleCommune(cle)) {
      throw new Error(`Clé de commune invalide : « ${cle} »`);
    }
    const contenu = communes.get(cle) as string;
    parcelles += decoderCommune(contenu).size;
    return `${cle}\t${contenu}`;
  });

  const enTete: EnTeteReferentiel = {
    format: FORMAT_REFERENTIEL,
    millesime,
    departements,
    communes: cles.length,
    parcelles,
  };
  verifierCouverture(enTete, options);

  return [JSON.stringify(enTete), ...lignes].join("\n") + "\n";
}

// Valide tout le fichier : un contenu tronqué ou altéré ne doit jamais écraser la table
export function lireReferentiel(texte: string, options: OptionsReferentiel = {}): Referentiel {
  const lignes = texte.split("\n");
  if (lignes[lignes.length - 1] === "") lignes.pop();

  const enTete = JSON.parse(lignes[0] ?? "") as EnTeteReferentiel;
  if (enTete?.format !== FORMAT_REFERENTIEL) {
    throw new Error(`Format de référentiel inattendu : ${String(enTete?.format)}`);
  }
  verifierCouverture(enTete, options);

  let parcelles = 0;
  let precedente = "";
  const communes: CommuneReferentiel[] = lignes.slice(1).map((ligne, index) => {
    const separateur = ligne.indexOf("\t");
    const cleCommune = ligne.slice(0, separateur);
    const contenu = ligne.slice(separateur + 1);

    if (separateur < 0 || !estCleCommune(cleCommune)) {
      throw new Error(`Ligne ${index + 2} : clé de commune invalide`);
    }
    if (cleCommune <= precedente) {
      throw new Error(`Ligne ${index + 2} : commune ${cleCommune} en double ou hors ordre`);
    }
    precedente = cleCommune;
    parcelles += decoderCommune(contenu).size;

    return { cleCommune, parcelles: contenu };
  });

  if (communes.length !== enTete.communes || parcelles !== enTete.parcelles) {
    throw new Error(
      `Référentiel tronqué : ${communes.length} communes et ${parcelles} parcelles lues, ` +
        `${enTete.communes} et ${enTete.parcelles} annoncées`,
    );
  }

  return { enTete, communes };
}
