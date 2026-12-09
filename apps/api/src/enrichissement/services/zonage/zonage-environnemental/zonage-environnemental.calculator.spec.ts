import { describe, it, expect, beforeEach } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { ZonageEnvironnemental } from "@mutafriches/shared-types";
import { ZonageEnvironnementalCalculator } from "./zonage-environnemental.calculator";
import {
  ResultatNatura2000,
  ResultatZnieff,
  ResultatParcNaturel,
  ResultatReserveNaturelle,
} from "./zonage-environnemental.types";

const SANS_NATURA: ResultatNatura2000 = { present: false, nombreZones: 0 };
const SANS_ZNIEFF: ResultatZnieff = { present: false, type1: false, type2: false, nombreZones: 0 };
const SANS_PARC: ResultatParcNaturel = { present: false, type: null };
const SANS_RESERVE: ResultatReserveNaturelle = { present: false, nombreReserves: 0 };

const NATURA: ResultatNatura2000 = { present: true, nombreZones: 1 };
const ZNIEFF: ResultatZnieff = { present: true, type1: true, type2: false, nombreZones: 1 };
const PARC_REGIONAL: ResultatParcNaturel = { present: true, type: "regional", nom: "Camargue" };
const PARC_NATIONAL: ResultatParcNaturel = { present: true, type: "national", nom: "Écrins" };
const RESERVE: ResultatReserveNaturelle = { present: true, nombreReserves: 1 };

describe("ZonageEnvironnementalCalculator", () => {
  let calculator: ZonageEnvironnementalCalculator;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ZonageEnvironnementalCalculator],
    }).compile();

    calculator = module.get<ZonageEnvironnementalCalculator>(ZonageEnvironnementalCalculator);
  });

  describe("evaluer", () => {
    describe("Priorité 1 - Natura 2000", () => {
      it("devrait retourner NATURA_2000 si présent (peu importe les autres)", () => {
        expect(calculator.evaluer(NATURA, ZNIEFF, PARC_REGIONAL, RESERVE)).toBe(
          ZonageEnvironnemental.NATURA_2000,
        );
      });

      it("devrait retourner NATURA_2000 sans autre zonage", () => {
        expect(calculator.evaluer(NATURA, SANS_ZNIEFF, SANS_PARC, SANS_RESERVE)).toBe(
          ZonageEnvironnemental.NATURA_2000,
        );
      });

      it("devrait gérer un résultat Natura 2000 avec 0 zone mais présent=true", () => {
        const natura: ResultatNatura2000 = { present: true, nombreZones: 0 };

        expect(calculator.evaluer(natura, SANS_ZNIEFF, SANS_PARC, SANS_RESERVE)).toBe(
          ZonageEnvironnemental.NATURA_2000,
        );
      });
    });

    describe("Priorité 2 - ZNIEFF", () => {
      it("devrait retourner ZNIEFF_TYPE_1_2 si présente (sans Natura 2000)", () => {
        expect(calculator.evaluer(SANS_NATURA, ZNIEFF, SANS_PARC, SANS_RESERVE)).toBe(
          ZonageEnvironnemental.ZNIEFF_TYPE_1_2,
        );
      });

      it("devrait retourner ZNIEFF même si parc naturel et réserve présents", () => {
        expect(calculator.evaluer(SANS_NATURA, ZNIEFF, PARC_REGIONAL, RESERVE)).toBe(
          ZonageEnvironnemental.ZNIEFF_TYPE_1_2,
        );
      });

      it("devrait ignorer une ZNIEFF non présente même avec des données", () => {
        const znieff: ResultatZnieff = {
          present: false,
          type1: true,
          type2: false,
          nombreZones: 1,
        };

        expect(calculator.evaluer(SANS_NATURA, znieff, SANS_PARC, SANS_RESERVE)).toBe(
          ZonageEnvironnemental.HORS_ZONE,
        );
      });
    });

    describe("Priorité 3 - Parc Naturel", () => {
      it("devrait retourner PARC_NATUREL_NATIONAL si type national", () => {
        expect(calculator.evaluer(SANS_NATURA, SANS_ZNIEFF, PARC_NATIONAL, SANS_RESERVE)).toBe(
          ZonageEnvironnemental.PARC_NATUREL_NATIONAL,
        );
      });

      it("devrait retourner PARC_NATUREL_REGIONAL si type regional", () => {
        expect(calculator.evaluer(SANS_NATURA, SANS_ZNIEFF, PARC_REGIONAL, SANS_RESERVE)).toBe(
          ZonageEnvironnemental.PARC_NATUREL_REGIONAL,
        );
      });

      it("devrait retourner PARC_NATUREL_REGIONAL même si réserve présente", () => {
        expect(calculator.evaluer(SANS_NATURA, SANS_ZNIEFF, PARC_REGIONAL, RESERVE)).toBe(
          ZonageEnvironnemental.PARC_NATUREL_REGIONAL,
        );
      });

      it("devrait retourner HORS_ZONE si parc présent mais type null", () => {
        const parc: ResultatParcNaturel = { present: true, type: null };

        expect(calculator.evaluer(SANS_NATURA, SANS_ZNIEFF, parc, SANS_RESERVE)).toBe(
          ZonageEnvironnemental.HORS_ZONE,
        );
      });
    });

    describe("Priorité 4 - Réserve Naturelle", () => {
      it("devrait retourner RESERVE_NATURELLE si présente", () => {
        expect(calculator.evaluer(SANS_NATURA, SANS_ZNIEFF, SANS_PARC, RESERVE)).toBe(
          ZonageEnvironnemental.RESERVE_NATURELLE,
        );
      });

      it("devrait retourner RESERVE_NATURELLE même avec plusieurs réserves", () => {
        const reserves: ResultatReserveNaturelle = { present: true, nombreReserves: 3 };

        expect(calculator.evaluer(SANS_NATURA, SANS_ZNIEFF, SANS_PARC, reserves)).toBe(
          ZonageEnvironnemental.RESERVE_NATURELLE,
        );
      });
    });

    describe("Aucun zonage", () => {
      it("devrait retourner HORS_ZONE si aucune zone présente", () => {
        expect(calculator.evaluer(SANS_NATURA, SANS_ZNIEFF, SANS_PARC, SANS_RESERVE)).toBe(
          ZonageEnvironnemental.HORS_ZONE,
        );
      });
    });

    describe("Détection indéterminée (route en échec)", () => {
      it("ne devrait jamais lire quatre détections en échec comme HORS_ZONE", () => {
        expect(calculator.evaluer(null, null, null, null)).toBeUndefined();
      });

      it.each([
        ["Natura 2000", [null, SANS_ZNIEFF, SANS_PARC, SANS_RESERVE]],
        ["ZNIEFF", [SANS_NATURA, null, SANS_PARC, SANS_RESERVE]],
        ["parc naturel", [SANS_NATURA, SANS_ZNIEFF, null, SANS_RESERVE]],
        ["réserve naturelle", [SANS_NATURA, SANS_ZNIEFF, SANS_PARC, null]],
      ] as const)(
        "devrait rester indéterminé si seule la détection %s a échoué",
        (_detection, [natura, znieff, parc, reserve]) => {
          expect(calculator.evaluer(natura, znieff, parc, reserve)).toBeUndefined();
        },
      );

      it("devrait rester indéterminé si une détection prioritaire a échoué, même avec une zone de rang inférieur", () => {
        expect(calculator.evaluer(null, ZNIEFF, PARC_REGIONAL, RESERVE)).toBeUndefined();
        expect(calculator.evaluer(SANS_NATURA, null, PARC_REGIONAL, RESERVE)).toBeUndefined();
        expect(calculator.evaluer(SANS_NATURA, SANS_ZNIEFF, null, RESERVE)).toBeUndefined();
      });

      it("devrait conclure si la zone trouvée prime sur les détections en échec", () => {
        expect(calculator.evaluer(NATURA, null, null, null)).toBe(
          ZonageEnvironnemental.NATURA_2000,
        );
        expect(calculator.evaluer(SANS_NATURA, ZNIEFF, null, null)).toBe(
          ZonageEnvironnemental.ZNIEFF_TYPE_1_2,
        );
        expect(calculator.evaluer(SANS_NATURA, SANS_ZNIEFF, PARC_REGIONAL, null)).toBe(
          ZonageEnvironnemental.PARC_NATUREL_REGIONAL,
        );
      });
    });
  });
});
