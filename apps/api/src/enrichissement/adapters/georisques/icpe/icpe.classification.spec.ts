import { describe, it, expect } from "vitest";
import { classerInstallation, distancesParCategorie, estSeveso } from "./icpe.classification";

describe("classerInstallation", () => {
  it.each([
    ["Autorisation", "En exploitation avec titre", "enExploitation"],
    ["Enregistrement", "En exploitation sans titre", "enExploitation"],
    ["Autorisation", "En fin d'exploitation", "fermee"],
    ["Enregistrement", "En fin d’exploitation", "fermee"],
    ["Autorisation", null, "etatNonRenseigne"],
    ["Enregistrement", "  ", "etatNonRenseigne"],
  ])("retient %s / %s en %s", (regime, etat, attendu) => {
    expect(classerInstallation(regime, etat)).toBe(attendu);
  });

  it.each([
    ["Autres régimes", null],
    ["Non ICPE", null],
    [null, "En exploitation avec titre"],
    ["Non ICPE", "En exploitation avec titre"],
  ])("écarte le régime %s", (regime, etat) => {
    expect(classerInstallation(regime, etat)).toBe("horsRegle");
  });

  it("écarte un état d'activité non reconnu", () => {
    expect(classerInstallation("Autorisation", "En construction")).toBe("horsRegle");
  });

  it("ignore la casse et les espaces", () => {
    expect(classerInstallation(" AUTORISATION ", "en exploitation avec titre")).toBe(
      "enExploitation",
    );
  });
});

describe("estSeveso", () => {
  it.each(["Seveso seuil haut", "Seveso seuil bas"])("reconnaît « %s »", (statut) => {
    expect(estSeveso(statut)).toBe(true);
  });

  it.each(["Non Seveso", null, undefined, "1", "2"])("écarte %s", (statut) => {
    expect(estSeveso(statut)).toBe(false);
  });
});

describe("distancesParCategorie", () => {
  it("garde la plus proche de chaque catégorie retenue", () => {
    const distances = distancesParCategorie([
      { regime: "Non ICPE", etatActivite: null, distance: 20 },
      { regime: "Autres régimes", etatActivite: null, distance: 40 },
      { regime: "Autorisation", etatActivite: "En exploitation avec titre", distance: 480 },
      { regime: "Enregistrement", etatActivite: "En exploitation avec titre", distance: 120 },
      { regime: "Autorisation", etatActivite: "En fin d'exploitation", distance: 53 },
      { regime: "Enregistrement", etatActivite: null, distance: 300 },
    ]);

    expect(distances).toEqual({ enExploitation: 120, fermee: 53, etatNonRenseigne: 300 });
  });

  it("ne renvoie aucune distance sans installation classée", () => {
    expect(
      distancesParCategorie([{ regime: "Non ICPE", etatActivite: null, distance: 452 }]),
    ).toEqual({});
  });
});
