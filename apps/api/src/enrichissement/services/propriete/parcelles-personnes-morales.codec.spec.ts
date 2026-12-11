import { describe, expect, it } from "vitest";
import {
  chercherCategorie,
  decoderCommune,
  decomposerIdentifiant,
  encoderCommune,
} from "./parcelles-personnes-morales.codec";
import { CategorieProprietaire } from "./proprietaire.calculator";

const PARCELLES = new Map<string, CategorieProprietaire>([
  ["000AB0008", "V"],
  ["000AB0001", "P"],
  ["000AB0003", "P"],
  ["0420B0150", "C"],
  ["000ZA9999", "H"],
]);

describe("decomposerIdentifiant", () => {
  it.each([
    ["49020000AK0118", "49020", "000AK0118"],
    ["2A0010000B1234", "2A001", "0000B1234"],
    ["97416000EL0140", "97416", "000EL0140"],
    ["132018010B0128", "13201", "8010B0128"],
    ["75101000AB0001", "75101", "000AB0001"],
  ])("découpe %s", (identifiant, cleCommune, suffixe) => {
    expect(decomposerIdentifiant(identifiant)).toEqual({ cleCommune, suffixe });
  });

  it("complète d'un zéro la section d'une lettre d'un identifiant de 13 caractères", () => {
    expect(decomposerIdentifiant("07019000B2188")).toEqual({
      cleCommune: "07019",
      suffixe: "0000B2188",
    });
  });

  it.each(["", "49020", "49020000AK01188", "4902A000AK0118", "49020000AK011X"])(
    "refuse « %s »",
    (identifiant) => {
      expect(decomposerIdentifiant(identifiant)).toBeNull();
    },
  );
});

describe("encodage d'une commune", () => {
  it("encode par section, en écarts de numéro suivis de la catégorie", () => {
    expect(encoderCommune(PARCELLES)).toBe("000AB1P2P5V;000ZA9999H;0420B150C");
  });

  it("restitue les parcelles encodées", () => {
    expect(decoderCommune(encoderCommune(PARCELLES))).toEqual(PARCELLES);
  });

  it("refuse un suffixe de parcelle invalide", () => {
    expect(() => encoderCommune(new Map([["00AB0001", "P"]]))).toThrow(/invalide/);
  });

  it.each(["000AB", "000AB1", "000AB1P2", "000AB1Z", "00AB1P", "000AB1P;", "000AB9999P1P"])(
    "refuse le contenu mal formé « %s »",
    (contenu) => {
      expect(() => decoderCommune(contenu)).toThrow();
    },
  );
});

describe("chercherCategorie", () => {
  const contenu = encoderCommune(PARCELLES);

  it.each([
    ["000AB0001", "P"],
    ["000AB0003", "P"],
    ["000AB0008", "V"],
    ["0420B0150", "C"],
    ["000ZA9999", "H"],
  ])("trouve %s", (suffixe, categorie) => {
    expect(chercherCategorie(contenu, suffixe)).toBe(categorie);
  });

  it.each(["000AB0002", "000AB0009", "000AC0001", "0430B0150"])(
    "renvoie null pour %s, absente du fichier",
    (suffixe) => {
      expect(chercherCategorie(contenu, suffixe)).toBeNull();
    },
  );
});
