import { describe, it, expect } from "vitest";
import {
  ajouterMois,
  DUREE_CONSERVATION_IDENTIFIANT_VISITEUR_MOIS,
  DUREE_VIE_IDENTIFIANT_VISITEUR_MOIS,
} from "./conservation";

describe("conservation de l'identifiant visiteur", () => {
  it("respecte les plafonds CNIL de la mesure d'audience exemptée", () => {
    expect(DUREE_VIE_IDENTIFIANT_VISITEUR_MOIS).toBeLessThanOrEqual(13);
    expect(DUREE_CONSERVATION_IDENTIFIANT_VISITEUR_MOIS).toBeLessThanOrEqual(25);
  });

  describe("ajouterMois", () => {
    it("ajoute et retire des mois en conservant le jour et l'heure", () => {
      const date = new Date("2026-12-04T10:30:00.000Z");
      expect(ajouterMois(date, 13).toISOString()).toBe("2028-01-04T10:30:00.000Z");
      expect(ajouterMois(date, -25).toISOString()).toBe("2024-11-04T10:30:00.000Z");
    });

    it("ramène le jour au dernier jour d'un mois plus court", () => {
      expect(ajouterMois(new Date("2026-01-31T00:00:00.000Z"), 1).toISOString()).toBe(
        "2026-02-28T00:00:00.000Z",
      );
      expect(ajouterMois(new Date("2028-03-31T00:00:00.000Z"), -1).toISOString()).toBe(
        "2028-02-29T00:00:00.000Z",
      );
    });

    it("ne modifie pas la date reçue", () => {
      const date = new Date("2026-06-24T00:00:00.000Z");
      ajouterMois(date, 13);
      expect(date.toISOString()).toBe("2026-06-24T00:00:00.000Z");
    });
  });
});
