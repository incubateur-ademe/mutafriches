import { describe, expect, it } from "vitest";
import { extraireCodeInsee, extraireDepartement } from "./cadastre.utils";

// IDU réels relevés au cadastre IGN (apicarto), un par territoire d'outre-mer couvert.
const PARCELLES_OUTRE_MER = [
  { territoire: "Guadeloupe", idu: "97105000AT0143", codeInsee: "97105", departement: "971" },
  { territoire: "Martinique", idu: "97209000BH0011", codeInsee: "97209", departement: "972" },
  { territoire: "Guyane", idu: "97302000AL0013", codeInsee: "97302", departement: "973" },
  { territoire: "La Réunion", idu: "97416000EL0140", codeInsee: "97416", departement: "974" },
  { territoire: "Mayotte", idu: "97611000AO0161", codeInsee: "97611", departement: "976" },
  { territoire: "Saint-Barthélemy", idu: "97701000AE0202", codeInsee: "97701", departement: "977" },
  { territoire: "Saint-Martin", idu: "97801000BP0001", codeInsee: "97801", departement: "978" },
];

describe("extraireCodeInsee", () => {
  it("extrait le code INSEE métropole (5 caractères)", () => {
    expect(extraireCodeInsee("49353000AC0628")).toBe("49353");
  });

  it("extrait le code INSEE corse", () => {
    expect(extraireCodeInsee("2a0040000B0045")).toBe("2A004");
  });

  it.each(PARCELLES_OUTRE_MER)(
    "extrait le code INSEE d'outre-mer sur 5 caractères ($territoire)",
    ({ idu, codeInsee }) => {
      expect(extraireCodeInsee(idu)).toBe(codeInsee);
    },
  );

  it("extrait le même code INSEE que la section soit préfixée d'un zéro ou non", () => {
    expect(extraireCodeInsee("972090000A0003")).toBe("97209");
    expect(extraireCodeInsee("97209000A0003")).toBe("97209");
  });

  it("résout les arrondissements (Paris) vers le code commune", () => {
    expect(extraireCodeInsee("75113000AB0001")).toBe("75056");
  });

  it("retourne une chaîne vide pour un identifiant invalide", () => {
    expect(extraireCodeInsee(undefined)).toBe("");
    expect(extraireCodeInsee("4")).toBe("");
  });
});

describe("extraireDepartement", () => {
  it("extrait un département métropolitain (2 chiffres)", () => {
    expect(extraireDepartement("490070000A0123")).toBe("49");
  });

  it("extrait un département corse (2A / 2B)", () => {
    expect(extraireDepartement("2A0040000B0045")).toBe("2A");
    expect(extraireDepartement("2b0040000B0045")).toBe("2B");
  });

  // Département administratif (3 chiffres), pas le « 97 » du découpage cadastral.
  it.each(PARCELLES_OUTRE_MER)(
    "extrait le département d'outre-mer sur 3 chiffres ($territoire)",
    ({ idu, departement }) => {
      expect(extraireDepartement(idu)).toBe(departement);
    },
  );

  it("renvoie une chaîne vide si l'identifiant est absent ou trop court", () => {
    expect(extraireDepartement(undefined)).toBe("");
    expect(extraireDepartement("")).toBe("");
    expect(extraireDepartement("4")).toBe("");
  });
});
