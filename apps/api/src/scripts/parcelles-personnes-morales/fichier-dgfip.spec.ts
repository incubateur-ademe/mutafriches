import { describe, expect, it } from "vitest";
import { AgregateurDepartement, lireLigne, verifierEnTete } from "./fichier-dgfip";
import { decoderCommune } from "../../enrichissement/services/propriete/parcelles-personnes-morales.codec";

// En-tête des fichiers du millésime 2026
const EN_TETE =
  "Département;Code Direction;Code Commune;Nom de la commune;Préfixe;Section;N° plan;N° voirie;" +
  "Indice de répétition;Code voie MAJIC;Code voie Rivoli;Nature voie;Nom voie;Contenance;SUF;" +
  "Nature culture;Contenance;Code droit - par;N° Majic - par;N° SIREN - par;Groupe personne - par;" +
  "Forme juridique - par;Forme juridique abrégée - par;Dénomination - par";

interface Champs {
  departement?: string;
  commune?: string;
  prefixe?: string;
  section?: string;
  plan?: string;
  droit?: string;
  majic?: string;
  groupe?: string;
  forme?: string;
  denomination?: string;
}

function ligne(champs: Champs = {}): string {
  const colonnes: string[] = new Array<string>(24).fill("");
  colonnes[0] = champs.departement ?? "49";
  colonnes[2] = champs.commune ?? "020";
  colonnes[4] = champs.prefixe ?? "";
  colonnes[5] = champs.section ?? "AK";
  colonnes[6] = champs.plan ?? "0118";
  colonnes[17] = champs.droit ?? "P - Propriétaire";
  colonnes[18] = champs.majic ?? "PBX001";
  colonnes[20] = champs.groupe ?? "4 - Commune";
  colonnes[21] = champs.forme ?? "7210";
  colonnes[23] = champs.denomination ?? "COMMUNE DE BEAUCOUZE";
  return colonnes.join(";");
}

describe("verifierEnTete", () => {
  it("accepte l'en-tête du millésime 2026, avec ou sans BOM", () => {
    expect(() => verifierEnTete(EN_TETE)).not.toThrow();
    expect(() => verifierEnTete(String.fromCharCode(0xfeff) + EN_TETE)).not.toThrow();
  });

  it("refuse un en-tête dont une colonne lue a changé de place", () => {
    const decale = EN_TETE.replace("Code Direction;", "");

    expect(() => verifierEnTete(decale)).toThrow(/En-tête inattendu/);
  });
});

describe("lireLigne", () => {
  it("reconstruit l'identifiant et lit le titulaire", () => {
    expect(lireLigne(ligne())).toEqual({
      cleCommune: "49020",
      suffixe: "000AK0118",
      numeroMajic: "PBX001",
      titulaire: { codeDroit: "P", groupe: "4", formeJuridique: "7210", bienNonDelimite: false },
    });
  });

  it.each([
    ["Corse", { departement: "2A", commune: "001", section: " B", plan: "1234" }, "2A0010000B1234"],
    [
      "outre-mer",
      { departement: "974", commune: "416", section: "EL", plan: "0140" },
      "97416000EL0140",
    ],
    [
      "Marseille",
      { departement: "13", commune: "201", prefixe: "801", section: " B", plan: "0128" },
      "132018010B0128",
    ],
    ["Paris", { departement: "75", commune: "101", section: "AB", plan: "0001" }, "75101000AB0001"],
  ])("reconstruit un identifiant en %s", (_cas, champs, identifiant) => {
    const lue = lireLigne(ligne(champs));

    expect(`${lue?.cleCommune}${lue?.suffixe}`).toBe(identifiant);
  });

  it("repère le propriétaire fictif d'un bien non délimité", () => {
    const lue = lireLigne(ligne({ denomination: "PROPRIETAIRES DU BND 049 020 AK 0118" }));

    expect(lue?.titulaire.bienNonDelimite).toBe(true);
  });

  it("rejette une ligne au nombre de colonnes inattendu ou à l'identifiant invalide", () => {
    expect(lireLigne(ligne() + ";")).toBeNull();
    expect(lireLigne(ligne({ plan: "01A8" }))).toBeNull();
  });
});

describe("AgregateurDepartement", () => {
  it("classe chaque parcelle d'après l'ensemble de ses titulaires", () => {
    const agregateur = new AgregateurDepartement();
    // Deux subdivisions fiscales de la même parcelle communale
    agregateur.ajouter(ligne());
    agregateur.ajouter(ligne());
    // Parcelle en démembrement entre une commune et une SCI
    agregateur.ajouter(ligne({ plan: "0119", droit: "N - Nu-propriétaire" }));
    agregateur.ajouter(
      ligne({
        plan: "0119",
        droit: "P - Propriétaire",
        majic: "PBX002",
        groupe: "0 - x",
        forme: "6540",
      }),
    );
    // Gérant seul : parcelle écartée
    agregateur.ajouter(
      ligne({ plan: "0120", droit: "G - Gérant", majic: "PBX003", groupe: "0 - x", forme: "5710" }),
    );
    agregateur.ajouter(ligne({ commune: "007", section: " C", plan: "0005" }));
    agregateur.ajouter("");
    agregateur.ajouter("ligne;invalide");

    const { communes, bilan } = agregateur.terminer();

    expect(decoderCommune(communes.get("49020") as string)).toEqual(
      new Map([
        ["000AK0118", "P"],
        ["000AK0119", "M"],
      ]),
    );
    expect(decoderCommune(communes.get("49007") as string)).toEqual(new Map([["0000C0005", "P"]]));
    expect(bilan).toEqual({ lignes: 7, lignesRejetees: 1, parcelles: 3, parcellesEcartees: 1 });
  });
});
