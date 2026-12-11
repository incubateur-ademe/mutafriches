import { CATEGORIES_PROPRIETAIRE, CategorieProprietaire } from "./proprietaire.calculator";

// Encodage compact des parcelles d'une commune (ADR-0063).
//
// Sections séparées par « ; ». Chaque section : préfixe (3) + section (2), puis pour chaque
// parcelle, triée par numéro, l'écart au numéro précédent suivi de sa catégorie.
// Ex. « 000AB1P2P5V » : section 000AB, parcelles 0001 (P), 0003 (P) et 0008 (V).

const SEPARATEUR_SECTIONS = ";";
const LONGUEUR_CODE_SECTION = 5;
const CLE_COMMUNE = /^(\d{2}|2[AB])\d{3}$/;
const SUFFIXE = /^\d{3}[0-9A-Z]{2}\d{4}$/;
const CODE_SECTION = /^\d{3}[0-9A-Z]{2}$/;
const CATEGORIES = new Set<string>(CATEGORIES_PROPRIETAIRE);

export interface IdentifiantDecompose {
  /** Département + commune (5 car.) ; code d'arrondissement à Paris, Lyon et Marseille */
  cleCommune: string;
  /** Préfixe (3) + section (2) + numéro (4) */
  suffixe: string;
}

// Accepte les 13 caractères d'une section d'une lettre sans zéro (cf. normalizeParcelId)
export function decomposerIdentifiant(identifiant: string): IdentifiantDecompose | null {
  const id = identifiant.trim().toUpperCase();
  const complet = id.length === 13 ? `${id.slice(0, 8)}0${id.slice(8)}` : id;
  if (complet.length !== 14) return null;

  const cleCommune = complet.slice(0, 5);
  const suffixe = complet.slice(5);
  return CLE_COMMUNE.test(cleCommune) && SUFFIXE.test(suffixe) ? { cleCommune, suffixe } : null;
}

export function estCleCommune(cle: string): boolean {
  return CLE_COMMUNE.test(cle);
}

export function encoderCommune(parcelles: ReadonlyMap<string, CategorieProprietaire>): string {
  const sections = new Map<string, Array<[number, CategorieProprietaire]>>();

  for (const [suffixe, categorie] of parcelles) {
    if (!SUFFIXE.test(suffixe)) {
      throw new Error(`Suffixe de parcelle invalide : « ${suffixe} »`);
    }
    const code = suffixe.slice(0, LONGUEUR_CODE_SECTION);
    const numero = Number(suffixe.slice(LONGUEUR_CODE_SECTION));
    const liste = sections.get(code) ?? [];
    liste.push([numero, categorie]);
    sections.set(code, liste);
  }

  return [...sections.keys()]
    .sort()
    .map((code) => {
      let precedent = 0;
      const jetons = (sections.get(code) as Array<[number, CategorieProprietaire]>)
        .sort((a, b) => a[0] - b[0])
        .map(([numero, categorie]) => {
          const jeton = `${numero - precedent}${categorie}`;
          precedent = numero;
          return jeton;
        });
      return code + jetons.join("");
    })
    .join(SEPARATEUR_SECTIONS);
}

// Parcourt les parcelles d'une section encodée ; lève une erreur sur un contenu mal formé
function* parcourirSection(section: string): Generator<[number, CategorieProprietaire]> {
  const code = section.slice(0, LONGUEUR_CODE_SECTION);
  if (!CODE_SECTION.test(code)) {
    throw new Error(`Section invalide : « ${section.slice(0, 20)} »`);
  }

  const jetons = /(\d+)([A-Z])/y;
  jetons.lastIndex = LONGUEUR_CODE_SECTION;
  let numero = 0;
  let fin = LONGUEUR_CODE_SECTION;

  for (let jeton = jetons.exec(section); jeton !== null; jeton = jetons.exec(section)) {
    numero += Number(jeton[1]);
    if (!CATEGORIES.has(jeton[2]) || numero > 9999) {
      throw new Error(`Section ${code} : parcelle invalide « ${jeton[0]} »`);
    }
    fin = jetons.lastIndex;
    yield [numero, jeton[2] as CategorieProprietaire];
  }

  if (fin !== section.length || fin === LONGUEUR_CODE_SECTION) {
    throw new Error(`Section ${code} : contenu mal formé`);
  }
}

export function decoderCommune(contenu: string): Map<string, CategorieProprietaire> {
  const parcelles = new Map<string, CategorieProprietaire>();

  for (const section of contenu.split(SEPARATEUR_SECTIONS)) {
    const code = section.slice(0, LONGUEUR_CODE_SECTION);
    for (const [numero, categorie] of parcourirSection(section)) {
      parcelles.set(code + String(numero).padStart(4, "0"), categorie);
    }
  }

  return parcelles;
}

// Catégorie d'une parcelle dans le contenu d'une commune, `null` si elle n'y figure pas
export function chercherCategorie(contenu: string, suffixe: string): CategorieProprietaire | null {
  const code = suffixe.slice(0, LONGUEUR_CODE_SECTION);
  const cible = Number(suffixe.slice(LONGUEUR_CODE_SECTION));
  const section = contenu.split(SEPARATEUR_SECTIONS).find((s) => s.startsWith(code));
  if (!section) return null;

  for (const [numero, categorie] of parcourirSection(section)) {
    if (numero === cible) return categorie;
    if (numero > cible) return null;
  }
  return null;
}
