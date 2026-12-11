import { describe, expect, it } from "vitest";
import { lireReferentiel, serialiserReferentiel } from "./referentiel.format";

const COMMUNES = new Map<string, string>([
  ["49020", "000AK118P1V"],
  ["2A001", "0000B1234C"],
  ["97401", "000AB1P1P"],
]);

function serialiser(departements = 101): string {
  return serialiserReferentiel(COMMUNES, 2026, departements);
}

describe("serialiserReferentiel", () => {
  it("écrit un en-tête puis une ligne par commune, triées", () => {
    const [enTete, ...lignes] = serialiser().trimEnd().split("\n");

    expect(JSON.parse(enTete)).toEqual({
      format: 1,
      millesime: 2026,
      departements: 101,
      communes: 3,
      parcelles: 5,
    });
    expect(lignes).toEqual(["2A001\t0000B1234C", "49020\t000AK118P1V", "97401\t000AB1P1P"]);
  });

  it("produit le même texte quel que soit l'ordre des communes", () => {
    const inverse = new Map([...COMMUNES.entries()].reverse());

    expect(serialiserReferentiel(inverse, 2026, 101)).toBe(serialiser());
  });

  it("refuse un fichier ne couvrant pas tous les départements, sauf essai local", () => {
    expect(() => serialiser(3)).toThrow(/incomplet/);
    expect(() => serialiserReferentiel(COMMUNES, 2026, 3, { partiel: true })).not.toThrow();
  });

  it("refuse une clé de commune ou un contenu invalide", () => {
    expect(() => serialiserReferentiel(new Map([["4902", "000AK1P"]]), 2026, 101)).toThrow(
      /commune/,
    );
    expect(() => serialiserReferentiel(new Map([["49020", "000AK"]]), 2026, 101)).toThrow();
  });
});

describe("lireReferentiel", () => {
  it("restitue l'en-tête et les communes", () => {
    const { enTete, communes } = lireReferentiel(serialiser());

    expect(enTete.millesime).toBe(2026);
    expect(communes).toEqual([
      { cleCommune: "2A001", parcelles: "0000B1234C" },
      { cleCommune: "49020", parcelles: "000AK118P1V" },
      { cleCommune: "97401", parcelles: "000AB1P1P" },
    ]);
  });

  it("refuse un fichier tronqué", () => {
    const lignes = serialiser().trimEnd().split("\n");

    expect(() => lireReferentiel(lignes.slice(0, -1).join("\n"))).toThrow(/tronqué/);
  });

  it("refuse un format inconnu", () => {
    const texte = serialiser().replace('"format":1', '"format":2');

    expect(() => lireReferentiel(texte)).toThrow(/Format/);
  });

  it("refuse un fichier partiel, sauf essai local", () => {
    const partiel = serialiserReferentiel(COMMUNES, 2026, 3, { partiel: true });

    expect(() => lireReferentiel(partiel)).toThrow(/incomplet/);
    expect(lireReferentiel(partiel, { partiel: true }).communes).toHaveLength(3);
  });

  it("refuse une commune en double ou un contenu altéré", () => {
    const [enTete, premiere] = serialiser().split("\n");

    expect(() => lireReferentiel([enTete, premiere, premiere, premiere].join("\n"))).toThrow(
      /double/,
    );
    expect(() => lireReferentiel(serialiser().replace("118P1V", "118P1"))).toThrow();
  });
});
