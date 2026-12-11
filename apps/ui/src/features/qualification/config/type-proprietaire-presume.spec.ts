import { describe, expect, it } from "vitest";
import { TypeProprietaire } from "@mutafriches/shared-types";
import { mentionTypePreRempli, mentionTypePresume } from "./type-proprietaire-presume";

describe("mentionTypePreRempli", () => {
  it("signale la valeur tant qu'elle est celle du fichier", () => {
    expect(mentionTypePreRempli(TypeProprietaire.PRIVE, "prive")).toContain("DGFiP");
  });

  it("disparaît dès que l'utilisateur choisit une autre valeur", () => {
    expect(mentionTypePreRempli(TypeProprietaire.PRIVE, "public")).toBeUndefined();
    expect(mentionTypePreRempli(TypeProprietaire.PRIVE, "")).toBeUndefined();
  });

  it.each([null, undefined])("ne dit rien sans type présumé (%s)", (presume) => {
    expect(mentionTypePreRempli(presume, "prive")).toBeUndefined();
    expect(mentionTypePreRempli(presume, "")).toBeUndefined();
  });
});

describe("mentionTypePresume", () => {
  it.each([
    [TypeProprietaire.PUBLIC, "Public"],
    [TypeProprietaire.PRIVE, "Privé"],
    [TypeProprietaire.MIXTE, "Mixte public et privé"],
    [TypeProprietaire.COPRO_INDIVISION, "Copropriété / Indivision"],
  ])("propose le type présumé %s avec son libellé d'interface", (presume, libelle) => {
    expect(mentionTypePresume(presume, "")).toContain(`DGFiP : ${libelle}.`);
  });

  it("se tait une fois le champ renseigné", () => {
    expect(mentionTypePresume(TypeProprietaire.PUBLIC, "prive")).toBeUndefined();
    expect(mentionTypePresume(TypeProprietaire.PUBLIC, "public")).toBeUndefined();
  });

  it.each([null, undefined])("ne dit rien sans type présumé (%s)", (presume) => {
    expect(mentionTypePresume(presume, "")).toBeUndefined();
  });
});
