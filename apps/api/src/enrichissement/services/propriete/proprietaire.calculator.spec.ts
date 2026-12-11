import { describe, expect, it } from "vitest";
import { TypeProprietaire } from "@mutafriches/shared-types";
import { ProprietaireCalculator, TitulaireDroit } from "./proprietaire.calculator";

function titulaire(
  groupe: string,
  formeJuridique: string,
  codeDroit = "P",
  bienNonDelimite = false,
): TitulaireDroit {
  return { codeDroit, groupe, formeJuridique, bienNonDelimite };
}

describe("ProprietaireCalculator.classerTitulaire", () => {
  it.each([
    ["commune", "4", "7210", "P"],
    ["département", "3", "7220", "P"],
    ["État", "1", "7113", "P"],
    ["établissement public", "9", "5599", "P"],
    ["communauté d'agglomération rangée en groupe 0", "0", "7348", "P"],
    ["EPIC rangé en groupe 0", "0", "4110", "P"],
    ["SCI", "0", "6540", "V"],
    ["SAS", "0", "5710", "V"],
    ["association", "0", "9220", "V"],
    ["groupe non renseigné", "", "6540", "V"],
    ["office public de l'habitat", "5", "4140", "P"],
    ["SA d'HLM", "5", "5546", "H"],
    ["SEM du groupe 6", "6", "5599", "S"],
    ["SA d'économie mixte rangée en groupe 0", "0", "5515", "S"],
    ["copropriétaires", "7", "6540", "C"],
    ["syndicat de copropriété", "0", "9110", "C"],
  ])("classe %s (groupe %s, forme %s) en %s", (_libelle, groupe, forme, attendu) => {
    expect(ProprietaireCalculator.classerTitulaire(titulaire(groupe, forme))).toBe(attendu);
  });

  it("classe le propriétaire fictif d'un bien non délimité en indivision", () => {
    expect(ProprietaireCalculator.classerTitulaire(titulaire("0", "9900", "P", true))).toBe("C");
  });
});

describe("ProprietaireCalculator.classerParcelle", () => {
  it("retient la catégorie de l'unique propriétaire", () => {
    expect(ProprietaireCalculator.classerParcelle([titulaire("4", "7210")])).toBe("P");
  });

  it("ignore les titulaires sans droit de propriété", () => {
    // Bail à construction : la commune reste propriétaire, l'office HLM est preneur
    const titulaires = [titulaire("4", "7210", "B"), titulaire("5", "4140", "R")];

    expect(ProprietaireCalculator.classerParcelle(titulaires)).toBe("P");
  });

  it("renvoie null quand aucune personne morale n'est propriétaire", () => {
    // Gérant ou usufruitier seul : le propriétaire est un particulier, absent du fichier
    expect(ProprietaireCalculator.classerParcelle([titulaire("0", "6540", "G")])).toBeNull();
    expect(ProprietaireCalculator.classerParcelle([titulaire("0", "5710", "U")])).toBeNull();
    expect(ProprietaireCalculator.classerParcelle([])).toBeNull();
  });

  it("classe en copropriété dès qu'un syndic figure parmi les titulaires", () => {
    expect(ProprietaireCalculator.classerParcelle([titulaire("0", "5710", "S")])).toBe("C");
    expect(
      ProprietaireCalculator.classerParcelle([titulaire("0", "6540"), titulaire("0", "5499", "S")]),
    ).toBe("C");
  });

  it("donne la priorité à la copropriété sur les autres catégories", () => {
    const titulaires = [titulaire("4", "7210"), titulaire("0", "9900", "P", true)];

    expect(ProprietaireCalculator.classerParcelle(titulaires)).toBe("C");
  });

  it("signale plusieurs catégories de propriétaires", () => {
    const titulaires = [titulaire("4", "7210"), titulaire("0", "6540", "N")];

    expect(ProprietaireCalculator.classerParcelle(titulaires)).toBe("M");
  });
});

describe("ProprietaireCalculator.agregerSite", () => {
  it.each([
    [["P"], TypeProprietaire.PUBLIC],
    [["V"], TypeProprietaire.PRIVE],
    [["H"], TypeProprietaire.PRIVE],
    [["S"], TypeProprietaire.MIXTE],
    [["C"], TypeProprietaire.COPRO_INDIVISION],
    [["M"], TypeProprietaire.MIXTE],
    [["V", "H", "V"], TypeProprietaire.PRIVE],
    [["P", "H"], TypeProprietaire.MIXTE],
    [["P", "V"], TypeProprietaire.MIXTE],
    [["C", "V"], TypeProprietaire.MIXTE],
  ] as const)("présume %j -> %s", (categories, attendu) => {
    expect(ProprietaireCalculator.agregerSite(categories)).toBe(attendu);
  });

  it("ne présume rien si une parcelle n'a pas de personne morale propriétaire", () => {
    expect(ProprietaireCalculator.agregerSite([null])).toBeNull();
    expect(ProprietaireCalculator.agregerSite(["P", null])).toBeNull();
    expect(ProprietaireCalculator.agregerSite([])).toBeNull();
  });

  it("ne présume jamais « ne sait pas »", () => {
    const types = (["P", "V", "H", "S", "C", "M"] as const).map((c) =>
      ProprietaireCalculator.versTypeProprietaire(c),
    );

    expect(types).not.toContain(TypeProprietaire.NE_SAIT_PAS);
  });
});
