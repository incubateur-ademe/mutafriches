import { describe, expect, it } from "vitest";
import { statutApiRisque } from "./diagnostic-risques.utils";

describe("statutApiRisque", () => {
  describe("ICPE", () => {
    const icpe = (distancesParCategorie?: Record<string, number>, presenceIcpe = true) =>
      statutApiRisque("icpe", { presenceIcpe, distancesParCategorie });

    it("signale une installation en exploitation à 250 m au plus", () => {
      expect(icpe({ enExploitation: 250 })).toBe("expose");
    });

    it("classe hors règle une installation en exploitation au-delà de 250 m", () => {
      expect(icpe({ enExploitation: 726 })).toBe("hors-regle");
    });

    it("signale la seule pollution pour une installation fermée à 100 m au plus", () => {
      expect(icpe({ fermee: 100, enExploitation: 400 })).toBe("pollution");
    });

    it("classe hors règle une installation fermée au-delà de 100 m", () => {
      expect(icpe({ fermee: 101 })).toBe("hors-regle");
    });

    it("classe hors règle les fiches d'un régime écarté", () => {
      expect(icpe(undefined)).toBe("hors-regle");
    });

    it("renvoie ok sans aucune fiche", () => {
      expect(icpe(undefined, false)).toBe("ok");
    });
  });

  describe("cavités", () => {
    it("signale une cavité à 500 m au plus", () => {
      expect(statutApiRisque("cavites", { exposition: true, distancePlusProche: 500 })).toBe(
        "expose",
      );
    });

    it("classe hors règle une cavité entre 500 m et 1 km", () => {
      expect(statutApiRisque("cavites", { exposition: true, distancePlusProche: 800 })).toBe(
        "hors-regle",
      );
    });

    it("renvoie ok sans cavité", () => {
      expect(statutApiRisque("cavites", { exposition: false })).toBe("ok");
    });
  });

  describe("autres APIs", () => {
    it("suit l'indicateur d'exposition de l'API", () => {
      expect(statutApiRisque("azi", { exposition: true })).toBe("expose");
      expect(statutApiRisque("tri", { exposition: false })).toBe("ok");
    });

    it("suit la présence d'un SIS", () => {
      expect(statutApiRisque("sis", { presenceSis: true })).toBe("expose");
    });
  });
});
