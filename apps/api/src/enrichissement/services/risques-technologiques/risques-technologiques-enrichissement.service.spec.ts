import { describe, it, expect, beforeEach } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { SourceEnrichissement } from "@mutafriches/shared-types";
import { RisquesTechnologiquesEnrichissementService } from "./risques-technologiques-enrichissement.service";
import { RisquesTechnologiquesCalculator } from "./risques-technologiques.calculator";
import { SisService } from "../../adapters/georisques/sis/sis.service";
import { IcpeService } from "../../adapters/georisques/icpe/icpe.service";
import { Site } from "../../../evaluation/entities/site.entity";
import {
  createMockSisService,
  createMockIcpeService,
  createMockRisquesTechnologiquesCalculator,
} from "../../__test-helpers__/enrichissement.mocks";

describe("RisquesTechnologiquesEnrichissementService", () => {
  let service: RisquesTechnologiquesEnrichissementService;
  let sisService: ReturnType<typeof createMockSisService>;
  let icpeService: ReturnType<typeof createMockIcpeService>;
  let calculator: ReturnType<typeof createMockRisquesTechnologiquesCalculator>;

  beforeEach(async () => {
    const mockSis = createMockSisService();
    const mockIcpe = createMockIcpeService();
    const mockCalculator = createMockRisquesTechnologiquesCalculator();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RisquesTechnologiquesEnrichissementService,
        { provide: SisService, useValue: mockSis },
        { provide: IcpeService, useValue: mockIcpe },
        { provide: RisquesTechnologiquesCalculator, useValue: mockCalculator },
      ],
    }).compile();

    service = module.get<RisquesTechnologiquesEnrichissementService>(
      RisquesTechnologiquesEnrichissementService,
    );
    sisService = mockSis;
    icpeService = mockIcpe;
    calculator = mockCalculator;
  });

  describe("enrichir", () => {
    it("devrait evaluer avec SIS et ICPE", async () => {
      // Arrange
      const site = new Site();
      site.identifiantParcelle = "29232000AB0123";
      site.coordonnees = { latitude: 48.0, longitude: -4.0 };

      sisService.getSisByLatLon.mockResolvedValue({
        success: true,
        data: { presenceSis: true },
      });

      icpeService.getIcpeByLatLon.mockResolvedValue({
        success: true,
        data: {
          nombreIcpe: 2,
          distancePlusProche: 300,
          distancesParCategorie: { enExploitation: 300 },
        },
      });

      calculator.evaluer.mockReturnValue(true);

      // Act
      const result = await service.enrichir(site);

      // Assert
      expect(calculator.evaluer).toHaveBeenCalledWith(true, 300, 500);
      expect(site.presenceRisquesTechnologiques).toBe(true);
      expect(result.success).toBe(true);
      expect(result.sourcesUtilisees).toContain(SourceEnrichissement.GEORISQUES_SIS);
      expect(result.sourcesUtilisees).toContain(SourceEnrichissement.GEORISQUES_ICPE);
    });

    it("devrait evaluer meme si SIS echoue (avec ICPE seul)", async () => {
      // Arrange
      const site = new Site();
      site.identifiantParcelle = "29232000AB0123";
      site.coordonnees = { latitude: 48.0, longitude: -4.0 };

      sisService.getSisByLatLon.mockResolvedValue({
        success: false,
        error: "Service indisponible",
      });

      icpeService.getIcpeByLatLon.mockResolvedValue({
        success: true,
        data: {
          nombreIcpe: 1,
          distancePlusProche: 200,
          distancesParCategorie: { enExploitation: 200 },
        },
      });

      calculator.evaluer.mockReturnValue(true);

      // Act
      const result = await service.enrichir(site);

      // Assert
      expect(calculator.evaluer).toHaveBeenCalledWith(false, 200, 500);
      expect(result.sourcesUtilisees).toContain(SourceEnrichissement.GEORISQUES_ICPE);
      expect(result.sourcesEchouees).toContain(SourceEnrichissement.GEORISQUES_SIS);
      expect(site.presenceRisquesTechnologiques).toBe(true);
    });

    it("devrait evaluer meme si ICPE echoue (avec SIS seul)", async () => {
      // Arrange
      const site = new Site();
      site.identifiantParcelle = "29232000AB0123";
      site.coordonnees = { latitude: 48.0, longitude: -4.0 };

      sisService.getSisByLatLon.mockResolvedValue({
        success: true,
        data: { presenceSis: true },
      });

      icpeService.getIcpeByLatLon.mockResolvedValue({
        success: false,
        error: "Service indisponible",
      });

      calculator.evaluer.mockReturnValue(true);

      // Act
      const result = await service.enrichir(site);

      // Assert
      expect(calculator.evaluer).toHaveBeenCalledWith(true, undefined, 500);
      expect(result.sourcesUtilisees).toContain(SourceEnrichissement.GEORISQUES_SIS);
      expect(result.sourcesEchouees).toContain(SourceEnrichissement.GEORISQUES_ICPE);
      expect(site.presenceRisquesTechnologiques).toBe(true);
    });

    it("devrait retourner false si les deux services echouent", async () => {
      // Arrange
      const site = new Site();
      site.identifiantParcelle = "29232000AB0123";
      site.coordonnees = { latitude: 48.0, longitude: -4.0 };

      sisService.getSisByLatLon.mockResolvedValue({
        success: false,
        error: "Service indisponible",
      });

      icpeService.getIcpeByLatLon.mockResolvedValue({
        success: false,
        error: "Service indisponible",
      });

      calculator.evaluer.mockReturnValue(false);

      // Act
      const result = await service.enrichir(site);

      // Assert
      expect(result.success).toBe(false);
      expect(result.sourcesEchouees).toHaveLength(2);
      expect(calculator.evaluer).toHaveBeenCalledWith(false, undefined, 500);
      expect(site.presenceRisquesTechnologiques).toBe(false);
    });

    it("devrait retourner echec si pas de coordonnees", async () => {
      // Arrange
      const site = new Site();
      site.identifiantParcelle = "29232000AB0123";
      site.coordonnees = undefined;

      // Act
      const result = await service.enrichir(site);

      // Assert
      expect(result.success).toBe(false);
      expect(result.sourcesEchouees).toContain(SourceEnrichissement.GEORISQUES_SIS);
      expect(result.sourcesEchouees).toContain(SourceEnrichissement.GEORISQUES_ICPE);
      expect(site.presenceRisquesTechnologiques).toBe(false);
    });

    it("devrait appeler les services en parallele", async () => {
      // Arrange
      const site = new Site();
      site.identifiantParcelle = "29232000AB0123";
      site.coordonnees = { latitude: 48.0, longitude: -4.0 };

      let sisCallTime = 0;
      let icpeCallTime = 0;

      sisService.getSisByLatLon.mockImplementation(async () => {
        sisCallTime = Date.now();
        await new Promise((resolve) => setTimeout(resolve, 10));
        return { success: true, data: { presenceSis: true } };
      });

      icpeService.getIcpeByLatLon.mockImplementation(async () => {
        icpeCallTime = Date.now();
        await new Promise((resolve) => setTimeout(resolve, 10));
        return { success: true, data: { nombreIcpe: 1, distancePlusProche: 300 } };
      });

      calculator.evaluer.mockReturnValue(true);

      // Act
      await service.enrichir(site);

      // Assert
      const timeDiff = Math.abs(sisCallTime - icpeCallTime);
      expect(timeDiff).toBeLessThan(5);
    });

    it("devrait enrichir sans distance ICPE si aucune installation", async () => {
      // Arrange
      const site = new Site();
      site.identifiantParcelle = "29232000AB0123";
      site.coordonnees = { latitude: 48.0, longitude: -4.0 };

      sisService.getSisByLatLon.mockResolvedValue({
        success: true,
        data: { presenceSis: false },
      });

      icpeService.getIcpeByLatLon.mockResolvedValue({
        success: true,
        data: { nombreIcpe: 0, distancePlusProche: undefined, distancesParCategorie: {} },
      });

      calculator.evaluer.mockReturnValue(false);

      // Act
      const result = await service.enrichir(site);

      // Assert
      expect(calculator.evaluer).toHaveBeenCalledWith(false, undefined, 500);
      expect(site.presenceRisquesTechnologiques).toBe(false);
    });
  });

  describe("règle ICPE par régime et état d'activité", () => {
    let serviceReel: RisquesTechnologiquesEnrichissementService;

    const siteDeTest = (): Site => {
      const site = new Site();
      site.identifiantParcelle = "36141000AP0267";
      site.coordonnees = { latitude: 46.59, longitude: 1.8 };
      return site;
    };

    const icpe = (distancePlusProche: number, distancesParCategorie: Record<string, number>) => {
      icpeService.getIcpeByLatLon.mockResolvedValue({
        success: true,
        data: { nombreIcpe: 1, distancePlusProche, distancesParCategorie },
      });
    };

    beforeEach(() => {
      serviceReel = new RisquesTechnologiquesEnrichissementService(
        sisService as unknown as SisService,
        icpeService as unknown as IcpeService,
        new RisquesTechnologiquesCalculator(),
      );
      sisService.getSisByLatLon.mockResolvedValue({ success: true, data: { presenceSis: false } });
    });

    it("ignore une fiche non classée, même toute proche", async () => {
      const site = siteDeTest();
      icpe(20, {});

      const result = await serviceReel.enrichir(site);

      expect(site.presenceRisquesTechnologiques).toBe(false);
      expect(result.sourcesUtilisees).toContain(SourceEnrichissement.GEORISQUES_ICPE);
    });

    it("ignore une installation classée fermée", async () => {
      const site = siteDeTest();
      icpe(53, { fermee: 53 });

      await serviceReel.enrichir(site);

      expect(site.presenceRisquesTechnologiques).toBe(false);
    });

    it("ignore une installation classée dont l'état n'est pas renseigné", async () => {
      const site = siteDeTest();
      icpe(120, { etatNonRenseigne: 120 });

      await serviceReel.enrichir(site);

      expect(site.presenceRisquesTechnologiques).toBe(false);
    });

    it("retient une installation classée en exploitation à moins de 500 m", async () => {
      const site = siteDeTest();
      icpe(20, { fermee: 20, enExploitation: 480 });

      await serviceReel.enrichir(site);

      expect(site.presenceRisquesTechnologiques).toBe(true);
    });

    it("ignore une installation en exploitation au-delà de 500 m", async () => {
      const site = siteDeTest();
      icpe(620, { enExploitation: 620 });

      await serviceReel.enrichir(site);

      expect(site.presenceRisquesTechnologiques).toBe(false);
    });

    it("garde le SIS comme déclencheur quand l'API ICPE échoue", async () => {
      const site = siteDeTest();
      sisService.getSisByLatLon.mockResolvedValue({ success: true, data: { presenceSis: true } });
      icpeService.getIcpeByLatLon.mockResolvedValue({ success: false, error: "timeout" });

      const result = await serviceReel.enrichir(site);

      expect(site.presenceRisquesTechnologiques).toBe(true);
      expect(result.sourcesEchouees).toContain(SourceEnrichissement.GEORISQUES_ICPE);
    });

    it("applique le rayon de test transmis", async () => {
      icpe(300, { enExploitation: 300 });
      const siteRayonCourt = siteDeTest();
      await serviceReel.enrichir(siteRayonCourt, { rayonIcpeMetres: 100 });
      expect(siteRayonCourt.presenceRisquesTechnologiques).toBe(false);

      icpe(800, { enExploitation: 800 });
      const siteRayonLong = siteDeTest();
      await serviceReel.enrichir(siteRayonLong, { rayonIcpeMetres: 1000 });
      expect(siteRayonLong.presenceRisquesTechnologiques).toBe(true);
    });
  });
});
