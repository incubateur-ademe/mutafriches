import { describe, it, expect, beforeEach, vi, type Mock } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { ZonageEnvironnemental, SourceEnrichissement } from "@mutafriches/shared-types";
import { ZonageEnvironnementalService } from "./zonage-environnemental.service";
import { ZonageEnvironnementalCalculator } from "./zonage-environnemental.calculator";
import { ApiCartoNatureService } from "../../../adapters/api-carto/nature/api-carto-nature.service";
import { ApiCartoNatureResponse } from "../../../adapters/api-carto/nature/api-carto-nature.types";
import { ApiResponse } from "../../../adapters/shared/api-response.types";
import { ParcelleGeometry } from "../../shared/geometry.types";

type Route =
  | "queryNatura2000Habitats"
  | "queryNatura2000Oiseaux"
  | "queryZnieff1"
  | "queryZnieff2"
  | "queryParcNaturelRegional"
  | "queryReservesNaturelles"
  | "queryReservesNaturellesCorse";

const ROUTES: Route[] = [
  "queryNatura2000Habitats",
  "queryNatura2000Oiseaux",
  "queryZnieff1",
  "queryZnieff2",
  "queryParcNaturelRegional",
  "queryReservesNaturelles",
  "queryReservesNaturellesCorse",
];

function zones(nombre: number, nom = "Zone"): ApiResponse<ApiCartoNatureResponse> {
  const features = Array.from({ length: nombre }, (_, i) => ({
    type: "Feature",
    id: `zone.${i}`,
    geometry: { type: "MultiPolygon", coordinates: [] },
    properties: { nom },
  }));
  return {
    success: true,
    data: { type: "FeatureCollection", features, totalFeatures: nombre },
    source: "API Carto Nature",
  };
}

const ECHEC: ApiResponse<ApiCartoNatureResponse> = {
  success: false,
  error: "Request failed with status code 404",
  source: "API Carto Nature",
};

describe("ZonageEnvironnementalService", () => {
  let service: ZonageEnvironnementalService;
  let api: Record<Route, Mock>;

  const geometrie: ParcelleGeometry = { type: "Point", coordinates: [2.3522, 48.8566] };

  // Toutes les routes répondent « aucune zone », sauf celles surchargées
  function simuler(reponses: Partial<Record<Route, ApiResponse<ApiCartoNatureResponse>>>): void {
    for (const route of ROUTES) {
      api[route].mockResolvedValue(reponses[route] ?? zones(0));
    }
  }

  beforeEach(async () => {
    api = Object.fromEntries(ROUTES.map((route) => [route, vi.fn()])) as Record<Route, Mock>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ZonageEnvironnementalService,
        ZonageEnvironnementalCalculator,
        { provide: ApiCartoNatureService, useValue: api },
      ],
    }).compile();

    service = module.get<ZonageEnvironnementalService>(ZonageEnvironnementalService);
  });

  describe("enrichir — toutes les routes répondent", () => {
    it("devrait retourner HORS_ZONE si aucune zone détectée", async () => {
      simuler({});

      const { result, evaluation } = await service.enrichir(geometrie);

      expect(evaluation.zonageFinal).toBe(ZonageEnvironnemental.HORS_ZONE);
      expect(result).toEqual({
        success: true,
        sourcesUtilisees: [SourceEnrichissement.API_CARTO_NATURE],
        sourcesEchouees: [],
        champsManquants: [],
      });
    });

    it("devrait détecter Natura 2000 (directive Habitats ou Oiseaux)", async () => {
      simuler({ queryNatura2000Habitats: zones(1), queryNatura2000Oiseaux: zones(1) });

      const { evaluation } = await service.enrichir(geometrie);

      expect(evaluation.natura2000).toEqual({ present: true, nombreZones: 2 });
      expect(evaluation.zonageFinal).toBe(ZonageEnvironnemental.NATURA_2000);
    });

    it("devrait détecter les ZNIEFF de type 1 et 2", async () => {
      simuler({ queryZnieff1: zones(1), queryZnieff2: zones(2) });

      const { evaluation } = await service.enrichir(geometrie);

      expect(evaluation.znieff).toEqual({
        present: true,
        type1: true,
        type2: true,
        nombreZones: 3,
      });
      expect(evaluation.zonageFinal).toBe(ZonageEnvironnemental.ZNIEFF_TYPE_1_2);
    });

    it("devrait détecter un parc naturel régional et son nom", async () => {
      simuler({ queryParcNaturelRegional: zones(1, "Camargue") });

      const { evaluation } = await service.enrichir(geometrie);

      expect(evaluation.parcNaturel).toEqual({ present: true, type: "regional", nom: "Camargue" });
      expect(evaluation.zonageFinal).toBe(ZonageEnvironnemental.PARC_NATUREL_REGIONAL);
    });

    it("devrait détecter une réserve naturelle hors Corse", async () => {
      simuler({ queryReservesNaturelles: zones(1) });

      const { evaluation } = await service.enrichir(geometrie);

      expect(evaluation.reserveNaturelle).toEqual({ present: true, nombreReserves: 1 });
      expect(evaluation.zonageFinal).toBe(ZonageEnvironnemental.RESERVE_NATURELLE);
    });

    it("devrait détecter une réserve naturelle de Corse", async () => {
      simuler({ queryReservesNaturellesCorse: zones(1) });

      const { evaluation } = await service.enrichir(geometrie);

      expect(evaluation.reserveNaturelle).toEqual({ present: true, nombreReserves: 1 });
      expect(evaluation.zonageFinal).toBe(ZonageEnvironnemental.RESERVE_NATURELLE);
    });

    it("devrait interroger chaque route une fois avec la géométrie du site", async () => {
      simuler({});

      await service.enrichir(geometrie);

      for (const route of ROUTES) {
        expect(api[route]).toHaveBeenCalledExactlyOnceWith(geometrie);
      }
    });
  });

  describe("enrichir — une route en échec n'est pas une absence", () => {
    it.each(ROUTES)("devrait laisser le zonage indéterminé si %s échoue", async (route) => {
      simuler({ [route]: ECHEC });

      const { result, evaluation } = await service.enrichir(geometrie);

      expect(evaluation.zonageFinal).toBeUndefined();
      expect(result.sourcesEchouees).toEqual([SourceEnrichissement.API_CARTO_NATURE]);
      expect(result.champsManquants).toEqual(["zonageEnvironnemental"]);
      // Les autres routes ont répondu : la source reste aussi parmi les sources utilisées
      expect(result.sourcesUtilisees).toEqual([SourceEnrichissement.API_CARTO_NATURE]);
    });

    it("devrait rendre la détection indéterminée (null), pas absente", async () => {
      simuler({ queryNatura2000Habitats: ECHEC, queryReservesNaturelles: ECHEC });

      const { evaluation } = await service.enrichir(geometrie);

      expect(evaluation.natura2000).toBeNull();
      expect(evaluation.reserveNaturelle).toBeNull();
      expect(evaluation.znieff).toEqual({
        present: false,
        type1: false,
        type2: false,
        nombreZones: 0,
      });
      expect(evaluation.parcNaturel).toEqual({ present: false, type: null });
    });

    it("devrait rester indéterminé si Natura 2000 échoue alors qu'une ZNIEFF est trouvée", async () => {
      simuler({
        queryNatura2000Habitats: ECHEC,
        queryNatura2000Oiseaux: ECHEC,
        queryZnieff1: zones(1),
      });

      const { result, evaluation } = await service.enrichir(geometrie);

      expect(evaluation.znieff?.present).toBe(true);
      expect(evaluation.zonageFinal).toBeUndefined();
      expect(result.champsManquants).toEqual(["zonageEnvironnemental"]);
    });

    it("devrait conclure si une zone est trouvée par l'autre route de la même détection", async () => {
      simuler({ queryNatura2000Habitats: zones(1), queryNatura2000Oiseaux: ECHEC });

      const { result, evaluation } = await service.enrichir(geometrie);

      expect(evaluation.natura2000).toEqual({ present: true, nombreZones: 1 });
      expect(evaluation.zonageFinal).toBe(ZonageEnvironnemental.NATURA_2000);
      expect(result.sourcesEchouees).toEqual([SourceEnrichissement.API_CARTO_NATURE]);
      expect(result.champsManquants).toEqual([]);
    });

    it("devrait conclure si la zone trouvée prime sur la route en échec", async () => {
      simuler({ queryZnieff2: zones(1), queryReservesNaturelles: ECHEC });

      const { result, evaluation } = await service.enrichir(geometrie);

      expect(evaluation.zonageFinal).toBe(ZonageEnvironnemental.ZNIEFF_TYPE_1_2);
      expect(result.sourcesEchouees).toEqual([SourceEnrichissement.API_CARTO_NATURE]);
      expect(result.champsManquants).toEqual([]);
    });

    it("devrait traiter une exception de l'adapter comme un échec de route", async () => {
      simuler({});
      api.queryZnieff1.mockRejectedValue(new Error("socket hang up"));

      const { result, evaluation } = await service.enrichir(geometrie);

      expect(evaluation.znieff).toBeNull();
      expect(evaluation.zonageFinal).toBeUndefined();
      expect(result.sourcesEchouees).toEqual([SourceEnrichissement.API_CARTO_NATURE]);
    });

    it("devrait retourner un échec complet si toutes les routes échouent", async () => {
      simuler(Object.fromEntries(ROUTES.map((route) => [route, ECHEC])));

      const { result, evaluation } = await service.enrichir(geometrie);

      expect(evaluation.zonageFinal).toBeUndefined();
      expect(result).toEqual({
        success: false,
        sourcesUtilisees: [],
        sourcesEchouees: [SourceEnrichissement.API_CARTO_NATURE],
        champsManquants: ["zonageEnvironnemental"],
      });
    });
  });
});
