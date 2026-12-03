import { describe, it, expect, beforeEach, vi } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import {
  StatutEnrichissement,
  RisqueRetraitGonflementArgile,
  RisqueCavitesSouterraines,
  RisqueInondation,
  ZonageEnvironnemental,
  ZonageReglementaire,
  ZonagePatrimonial,
} from "@mutafriches/shared-types";
import { EnrichissementService } from "./enrichissement.service";
import { CadastreEnrichissementService } from "./cadastre/cadastre-enrichissement.service";
import { EnergieEnrichissementService } from "./energie/energie-enrichissement.service";
import { ReseauChaleurEnrichissementService } from "./energie/reseau-chaleur-enrichissement.service";
import { TransportEnrichissementService } from "./transport/transport-enrichissement.service";
import { IteFretEnrichissementService } from "./transport/ite-fret-enrichissement.service";
import { UrbanismeEnrichissementService } from "./urbanisme/urbanisme-enrichissement.service";
import { IcuEnrichissementService } from "./climat/icu-enrichissement.service";
import { QpvEnrichissementService } from "./qpv/qpv-enrichissement.service";
import { ZaeEnrichissementService } from "./zae/zae-enrichissement.service";
import { SaturationReseauEnrEnrichissementService } from "./reseau-electrique-enr/saturation-reseau-enr-enrichissement.service";
import { RisquesNaturelsEnrichissementService } from "./risques-naturels/risques-naturels-enrichissement.service";
import { RisquesTechnologiquesEnrichissementService } from "./risques-technologiques/risques-technologiques-enrichissement.service";
import { GeoRisquesEnrichissementService } from "./georisques/georisques-enrichissement.service";
import { EnrichissementRepository } from "../repositories/enrichissement.repository";
import { PollutionDetectionService } from "./pollution/pollution-detection.service";
import { EnrEnrichissementService } from "./enr/enr-enrichissement.service";
import { EnrCalculator } from "./enr/enr.calculator";
import { Site } from "../../evaluation/entities/site.entity";
import {
  createMockCadastreEnrichissementService,
  createMockEnergieEnrichissementService,
  createMockReseauChaleurEnrichissementService,
  createMockTransportEnrichissementService,
  createMockIteFretEnrichissementService,
  createMockUrbanismeEnrichissementService,
  createMockIcuEnrichissementService,
  createMockQpvEnrichissementService,
  createMockZaeEnrichissementService,
  createMockSaturationReseauEnrEnrichissementService,
  createMockRisquesNaturelsEnrichissementService,
  createMockRisquesTechnologiquesEnrichissementService,
  createMockGeoRisquesEnrichissementService,
  createMockEnrichissementRepository,
  createMockZonageOrchestratorService,
  createMockPollutionDetectionService,
  createMockEnrEnrichissementService,
  createMockEnrCalculator,
  createMockSiteRepository,
} from "../__test-helpers__/enrichissement.mocks";
import { ZonageOrchestratorService } from "./zonage";
import { SiteRepository } from "../repositories/site.repository";
import { AttributaireService } from "../../attributaire/attributaire.service";

describe("EnrichissementService", () => {
  let service: EnrichissementService;
  let cadastreEnrichissement: ReturnType<typeof createMockCadastreEnrichissementService>;
  let energieEnrichissement: ReturnType<typeof createMockEnergieEnrichissementService>;
  let reseauChaleurEnrichissement: ReturnType<typeof createMockReseauChaleurEnrichissementService>;
  let transportEnrichissement: ReturnType<typeof createMockTransportEnrichissementService>;
  let urbanismeEnrichissement: ReturnType<typeof createMockUrbanismeEnrichissementService>;
  let risquesNaturelsEnrichissement: ReturnType<
    typeof createMockRisquesNaturelsEnrichissementService
  >;
  let risquesTechnologiquesEnrichissement: ReturnType<
    typeof createMockRisquesTechnologiquesEnrichissementService
  >;
  let georisquesEnrichissement: ReturnType<typeof createMockGeoRisquesEnrichissementService>;
  let zonageOrchestrator: ReturnType<typeof createMockZonageOrchestratorService>;
  let pollutionDetection: ReturnType<typeof createMockPollutionDetectionService>;
  let enrichissementRepository: ReturnType<typeof createMockEnrichissementRepository>;
  let attributaireService: { rafraichirEnArrierePlan: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    const mockCadastre = createMockCadastreEnrichissementService();
    const mockEnergie = createMockEnergieEnrichissementService();
    const mockReseauChaleur = createMockReseauChaleurEnrichissementService();
    const mockTransport = createMockTransportEnrichissementService();
    const mockIteFret = createMockIteFretEnrichissementService();
    const mockUrbanisme = createMockUrbanismeEnrichissementService();
    const mockIcu = createMockIcuEnrichissementService();
    const mockQpv = createMockQpvEnrichissementService();
    const mockZae = createMockZaeEnrichissementService();
    const mockSaturationEnr = createMockSaturationReseauEnrEnrichissementService();
    const mockRisquesNaturels = createMockRisquesNaturelsEnrichissementService();
    const mockRisquesTechnologiques = createMockRisquesTechnologiquesEnrichissementService();
    const mockGeoRisques = createMockGeoRisquesEnrichissementService();
    const mockZonageOrchestrator = createMockZonageOrchestratorService();
    const mockEnrEnrichissement = createMockEnrEnrichissementService();
    const mockEnrCalculator = createMockEnrCalculator();
    const mockPollutionDetection = createMockPollutionDetectionService();
    const mockRepository = createMockEnrichissementRepository();
    const mockSiteRepository = createMockSiteRepository();
    const mockAttributaire = { rafraichirEnArrierePlan: vi.fn() };

    // Configuration par défaut du mock ENR
    mockEnrEnrichissement.enrichir.mockResolvedValue({
      result: { success: true, sourcesUtilisees: ["ZAER-ENR"], sourcesEchouees: [] },
      data: undefined,
    });

    // Configuration par défaut du mock pollution
    mockPollutionDetection.enrichir.mockResolvedValue({
      success: true,
      sourcesUtilisees: ["ADEME-Sites-Pollues"],
      sourcesEchouees: [],
    });

    // Configuration par défaut du mock ITE fret
    mockIteFret.enrichir.mockResolvedValue({
      success: true,
      sourcesUtilisees: ["ITE-Fret"],
      sourcesEchouees: [],
    });

    // Configuration par défaut du mock ICU
    mockIcu.enrichir.mockResolvedValue({
      success: true,
      sourcesUtilisees: ["ICU-CSTB"],
      sourcesEchouees: [],
    });

    // Configuration par défaut du mock QPV
    mockQpv.enrichir.mockResolvedValue({
      success: true,
      sourcesUtilisees: ["QPV-ANCT"],
      sourcesEchouees: [],
    });

    // Configuration par défaut du mock ZAE
    mockZae.enrichir.mockResolvedValue({
      success: true,
      sourcesUtilisees: ["ZAE-Fusac-Cerema"],
      sourcesEchouees: [],
    });

    // Configuration par défaut du mock saturation réseau EnR
    mockSaturationEnr.enrichir.mockResolvedValue({
      success: true,
      sourcesUtilisees: ["Enedis-Zones-Contrainte-EnR"],
      sourcesEchouees: [],
    });

    // Configuration par defaut du mock cache (pas de cache)
    mockRepository.findValidCache.mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EnrichissementService,
        { provide: CadastreEnrichissementService, useValue: mockCadastre },
        { provide: EnergieEnrichissementService, useValue: mockEnergie },
        { provide: ReseauChaleurEnrichissementService, useValue: mockReseauChaleur },
        { provide: TransportEnrichissementService, useValue: mockTransport },
        { provide: IteFretEnrichissementService, useValue: mockIteFret },
        { provide: UrbanismeEnrichissementService, useValue: mockUrbanisme },
        { provide: IcuEnrichissementService, useValue: mockIcu },
        { provide: QpvEnrichissementService, useValue: mockQpv },
        { provide: ZaeEnrichissementService, useValue: mockZae },
        { provide: SaturationReseauEnrEnrichissementService, useValue: mockSaturationEnr },
        { provide: RisquesNaturelsEnrichissementService, useValue: mockRisquesNaturels },
        {
          provide: RisquesTechnologiquesEnrichissementService,
          useValue: mockRisquesTechnologiques,
        },
        { provide: GeoRisquesEnrichissementService, useValue: mockGeoRisques },
        { provide: ZonageOrchestratorService, useValue: mockZonageOrchestrator },
        { provide: PollutionDetectionService, useValue: mockPollutionDetection },
        { provide: EnrEnrichissementService, useValue: mockEnrEnrichissement },
        { provide: EnrCalculator, useValue: mockEnrCalculator },
        { provide: EnrichissementRepository, useValue: mockRepository },
        { provide: SiteRepository, useValue: mockSiteRepository },
        { provide: AttributaireService, useValue: mockAttributaire },
      ],
    }).compile();

    service = module.get<EnrichissementService>(EnrichissementService);
    cadastreEnrichissement = mockCadastre;
    energieEnrichissement = mockEnergie;
    reseauChaleurEnrichissement = mockReseauChaleur;
    transportEnrichissement = mockTransport;
    urbanismeEnrichissement = mockUrbanisme;
    risquesNaturelsEnrichissement = mockRisquesNaturels;
    risquesTechnologiquesEnrichissement = mockRisquesTechnologiques;
    georisquesEnrichissement = mockGeoRisques;
    zonageOrchestrator = mockZonageOrchestrator;
    pollutionDetection = mockPollutionDetection;
    enrichissementRepository = mockRepository;
    attributaireService = mockAttributaire;
  });

  describe("enrichir", () => {
    const identifiantTest = "29232000AB0123";

    it("devrait orchestrer tous les sous-domaines dans l'ordre", async () => {
      // Arrange
      const site = createMockSite();
      cadastreEnrichissement.enrichir.mockResolvedValue({
        site,
        result: { success: true, sourcesUtilisees: ["cadastre"], sourcesEchouees: [] },
      });
      energieEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["enedis"],
        sourcesEchouees: [],
      });
      reseauChaleurEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["France-Chaleur-Urbaine"],
        sourcesEchouees: [],
      });
      transportEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["transport"],
        sourcesEchouees: [],
      });
      urbanismeEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["overpass"],
        sourcesEchouees: [],
      });
      risquesNaturelsEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["rga"],
        sourcesEchouees: [],
      });
      risquesTechnologiquesEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["sis"],
        sourcesEchouees: [],
      });
      georisquesEnrichissement.enrichir.mockResolvedValue({
        result: { success: true, sourcesUtilisees: ["georisques"], sourcesEchouees: [] },
        data: undefined,
      });
      zonageOrchestrator.enrichir.mockResolvedValue({
        result: { success: true, sourcesUtilisees: ["API_CARTO_GPU"], sourcesEchouees: [] },
        zonageEnvironnemental: "hors-zone",
        zonagePatrimonial: "non-concerne",
        zonageReglementaire: "zone-urbaine-u",
        evaluations: { environnemental: null, patrimonial: null, reglementaire: null },
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      await service.enrichir(identifiantTest);

      // Assert
      expect(cadastreEnrichissement.enrichir).toHaveBeenCalledWith(identifiantTest);
      expect(energieEnrichissement.enrichir).toHaveBeenCalledWith(site);
      expect(transportEnrichissement.enrichir).toHaveBeenCalledWith(site);
      expect(urbanismeEnrichissement.enrichir).toHaveBeenCalledWith(site);
      expect(risquesNaturelsEnrichissement.enrichir).toHaveBeenCalledWith(site);
      expect(risquesTechnologiquesEnrichissement.enrichir).toHaveBeenCalledWith(site, {});
      expect(georisquesEnrichissement.enrichir).toHaveBeenCalled();
    });

    it("devrait construire le DTO de sortie complet", async () => {
      // Arrange
      const site = createMockSite();
      cadastreEnrichissement.enrichir.mockResolvedValue({
        site,
        result: { success: true, sourcesUtilisees: ["cadastre"], sourcesEchouees: [] },
      });
      energieEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["enedis"],
        sourcesEchouees: [],
      });
      reseauChaleurEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["France-Chaleur-Urbaine"],
        sourcesEchouees: [],
      });
      transportEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["transport"],
        sourcesEchouees: [],
      });
      urbanismeEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["overpass"],
        sourcesEchouees: [],
      });
      risquesNaturelsEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["rga"],
        sourcesEchouees: [],
      });
      risquesTechnologiquesEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["sis"],
        sourcesEchouees: [],
      });
      georisquesEnrichissement.enrichir.mockResolvedValue({
        result: { success: true, sourcesUtilisees: ["georisques"], sourcesEchouees: [] },
        data: { metadata: { sourcesUtilisees: [], sourcesEchouees: [] } },
      });
      zonageOrchestrator.enrichir.mockResolvedValue({
        result: { success: true, sourcesUtilisees: ["API_CARTO_GPU"], sourcesEchouees: [] },
        zonageEnvironnemental: "hors-zone",
        zonagePatrimonial: "non-concerne",
        zonageReglementaire: "zone-urbaine-u",
        evaluations: { environnemental: null, patrimonial: null, reglementaire: null },
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      const result = await service.enrichir(identifiantTest);

      // Assert
      expect(result.identifiantParcelle).toBe(identifiantTest);
      expect(result.codeInsee).toBe("29232");
      expect(result.commune).toBe("Quimper");
      expect(result.surfaceSite).toBe(1000);
      expect(result.sourcesUtilisees).toHaveLength(16);
      // Le cast `as EnrichissementOutputDto` du bloc de sortie masque un champ oublié :
      // l'assertion est le seul filet sur la présence du critère dans le DTO.
      expect(result).toHaveProperty("distanceReseauChaleur");
      expect(result).toHaveProperty("siteEnQpv");
      expect(result).toHaveProperty("saturationReseauEnr");
      expect(result).toHaveProperty("siteEnZae");
    });

    it("devrait persister l'enrichissement avec statut SUCCES", async () => {
      // Arrange
      const site = createMockSite();
      setupAllMocksSuccess(site, {
        cadastreEnrichissement,
        energieEnrichissement,
        transportEnrichissement,
        urbanismeEnrichissement,
        risquesNaturelsEnrichissement,
        risquesTechnologiquesEnrichissement,
        georisquesEnrichissement,
        zonageOrchestrator,
        reseauChaleurEnrichissement,
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      await service.enrichir(identifiantTest);

      // Assert
      expect(enrichissementRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          identifiantCadastral: identifiantTest,
          statut: StatutEnrichissement.SUCCES,
          codeInsee: "29232",
          commune: "Quimper",
        }),
      );
      expect(attributaireService.rafraichirEnArrierePlan).toHaveBeenCalledWith(
        [identifiantTest],
        expect.objectContaining({ complet: true }),
      );
    });

    it("devrait retourner statut PARTIEL si certains services echouent", async () => {
      // Arrange
      const site = createMockSite();
      cadastreEnrichissement.enrichir.mockResolvedValue({
        site,
        result: { success: true, sourcesUtilisees: ["cadastre"], sourcesEchouees: [] },
      });
      energieEnrichissement.enrichir.mockResolvedValue({
        success: false,
        sourcesUtilisees: [],
        sourcesEchouees: ["enedis"],
      });
      reseauChaleurEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["France-Chaleur-Urbaine"],
        sourcesEchouees: [],
      });
      transportEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["transport"],
        sourcesEchouees: [],
      });
      urbanismeEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["overpass"],
        sourcesEchouees: [],
      });
      risquesNaturelsEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["rga"],
        sourcesEchouees: [],
      });
      risquesTechnologiquesEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: ["sis"],
        sourcesEchouees: [],
      });
      georisquesEnrichissement.enrichir.mockResolvedValue({
        result: { success: true, sourcesUtilisees: ["georisques"], sourcesEchouees: [] },
        data: undefined,
      });
      zonageOrchestrator.enrichir.mockResolvedValue({
        result: { success: true, sourcesUtilisees: ["API_CARTO_GPU"], sourcesEchouees: [] },
        zonageEnvironnemental: "hors-zone",
        zonagePatrimonial: "non-concerne",
        zonageReglementaire: "zone-urbaine-u",
        evaluations: { environnemental: null, patrimonial: null, reglementaire: null },
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      await service.enrichir(identifiantTest);

      // Assert
      expect(enrichissementRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          statut: StatutEnrichissement.PARTIEL,
        }),
      );
      expect(attributaireService.rafraichirEnArrierePlan).toHaveBeenCalledWith(
        [identifiantTest],
        expect.objectContaining({ complet: false }),
      );
    });

    it("devrait lancer une erreur si cadastre echoue", async () => {
      // Arrange
      cadastreEnrichissement.enrichir.mockResolvedValue({
        site: null,
        result: { success: false, sourcesUtilisees: [], sourcesEchouees: ["cadastre"] },
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act & Assert
      await expect(service.enrichir(identifiantTest)).rejects.toThrow();
      expect(attributaireService.rafraichirEnArrierePlan).not.toHaveBeenCalled();
    });

    it("devrait persister l'echec meme si erreur", async () => {
      // Arrange
      cadastreEnrichissement.enrichir.mockRejectedValue(new Error("Service indisponible"));
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      try {
        await service.enrichir(identifiantTest);
      } catch {
        // Ignoré
      }

      // Assert
      expect(enrichissementRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          statut: StatutEnrichissement.ECHEC,
          messageErreur: "Service indisponible",
        }),
      );
    });

    it("devrait ne pas bloquer si le repository echoue", async () => {
      // Arrange
      const site = createMockSite();
      setupAllMocksSuccess(site, {
        cadastreEnrichissement,
        energieEnrichissement,
        transportEnrichissement,
        urbanismeEnrichissement,
        risquesNaturelsEnrichissement,
        risquesTechnologiquesEnrichissement,
        georisquesEnrichissement,
        zonageOrchestrator,
        reseauChaleurEnrichissement,
      });
      enrichissementRepository.save.mockRejectedValue(new Error("DB error"));

      // Act & Assert
      await expect(service.enrichir(identifiantTest)).resolves.toBeDefined();
    });

    it("devrait inclure source et integrateur dans la persistence", async () => {
      // Arrange
      const site = createMockSite();
      setupAllMocksSuccess(site, {
        cadastreEnrichissement,
        energieEnrichissement,
        transportEnrichissement,
        urbanismeEnrichissement,
        risquesNaturelsEnrichissement,
        risquesTechnologiquesEnrichissement,
        georisquesEnrichissement,
        zonageOrchestrator,
        reseauChaleurEnrichissement,
      });
      enrichissementRepository.save.mockResolvedValue({});

      const sourceUtilisation = "cartofriches";
      const integrateur = "partenaire-test";

      // Act
      await service.enrichir(identifiantTest, sourceUtilisation, integrateur);

      // Assert
      expect(enrichissementRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceUtilisation,
          integrateur,
        }),
      );
    });

    it("devrait appeler tous les services meme sans coordonnees (chacun gère le cas en interne)", async () => {
      // Arrange
      const siteSansCoordonnees = createMockSite();
      siteSansCoordonnees.coordonnees = undefined;

      cadastreEnrichissement.enrichir.mockResolvedValue({
        site: siteSansCoordonnees,
        result: { success: true, sourcesUtilisees: ["cadastre"], sourcesEchouees: [] },
      });
      energieEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: [],
        sourcesEchouees: [],
      });
      reseauChaleurEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: [],
        sourcesEchouees: [],
      });
      transportEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: [],
        sourcesEchouees: [],
      });
      urbanismeEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: [],
        sourcesEchouees: [],
      });
      risquesNaturelsEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: [],
        sourcesEchouees: [],
      });
      risquesTechnologiquesEnrichissement.enrichir.mockResolvedValue({
        success: true,
        sourcesUtilisees: [],
        sourcesEchouees: [],
      });
      georisquesEnrichissement.enrichir.mockResolvedValue({
        result: { success: false, sourcesUtilisees: [], sourcesEchouees: [] },
        data: undefined,
      });
      zonageOrchestrator.enrichir.mockResolvedValue({
        result: { success: true, sourcesUtilisees: ["API_CARTO_GPU"], sourcesEchouees: [] },
        zonageEnvironnemental: "hors-zone",
        zonagePatrimonial: "non-concerne",
        zonageReglementaire: "zone-urbaine-u",
        evaluations: { environnemental: null, patrimonial: null, reglementaire: null },
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      await service.enrichir(identifiantTest);

      // Assert — tous les services sont appelés, même sans coordonnées
      expect(georisquesEnrichissement.enrichir).toHaveBeenCalledWith(siteSansCoordonnees);
      expect(risquesNaturelsEnrichissement.enrichir).toHaveBeenCalledWith(siteSansCoordonnees);
      expect(risquesTechnologiquesEnrichissement.enrichir).toHaveBeenCalledWith(
        siteSansCoordonnees,
        {},
      );
    });
  });

  describe("cache", () => {
    const identifiantTest = "29232000AB0123";

    it("devrait retourner les donnees du cache si disponibles", async () => {
      // Arrange
      const cachedData = createMockCachedEnrichissement();
      enrichissementRepository.findValidCache.mockResolvedValue({
        id: "cached-id-123",
        donnees: cachedData,
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      const result = await service.enrichir(identifiantTest);

      // Assert
      expect(result).toEqual(cachedData);
      expect(enrichissementRepository.findValidCache).toHaveBeenCalledWith(identifiantTest, false);
    });

    it("devrait ne pas appeler les services si cache disponible", async () => {
      // Arrange
      const cachedData = createMockCachedEnrichissement();
      enrichissementRepository.findValidCache.mockResolvedValue({
        id: "cached-id-123",
        donnees: cachedData,
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      await service.enrichir(identifiantTest);

      // Assert
      expect(cadastreEnrichissement.enrichir).not.toHaveBeenCalled();
      expect(energieEnrichissement.enrichir).not.toHaveBeenCalled();
      expect(transportEnrichissement.enrichir).not.toHaveBeenCalled();
      expect(urbanismeEnrichissement.enrichir).not.toHaveBeenCalled();
      expect(risquesNaturelsEnrichissement.enrichir).not.toHaveBeenCalled();
      expect(risquesTechnologiquesEnrichissement.enrichir).not.toHaveBeenCalled();
      expect(georisquesEnrichissement.enrichir).not.toHaveBeenCalled();
      expect(pollutionDetection.enrichir).not.toHaveBeenCalled();
    });

    it("devrait enregistrer l'utilisation du cache avec enrichissementSourceId", async () => {
      // Arrange
      const cachedData = createMockCachedEnrichissement();
      const cacheSourceId = "cached-id-123";
      enrichissementRepository.findValidCache.mockResolvedValue({
        id: cacheSourceId,
        donnees: cachedData,
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      await service.enrichir(identifiantTest, "mutafriches", "test-integrateur");

      // Assert
      expect(enrichissementRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          identifiantCadastral: identifiantTest,
          statut: StatutEnrichissement.SUCCES,
          enrichissementSourceId: cacheSourceId,
          sourceUtilisation: "mutafriches",
          integrateur: "test-integrateur",
        }),
      );
    });

    it("devrait faire un enrichissement complet si pas de cache", async () => {
      // Arrange
      enrichissementRepository.findValidCache.mockResolvedValue(null);
      const site = createMockSite();
      setupAllMocksSuccess(site, {
        cadastreEnrichissement,
        energieEnrichissement,
        transportEnrichissement,
        urbanismeEnrichissement,
        risquesNaturelsEnrichissement,
        risquesTechnologiquesEnrichissement,
        georisquesEnrichissement,
        zonageOrchestrator,
        reseauChaleurEnrichissement,
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      await service.enrichir(identifiantTest);

      // Assert
      expect(cadastreEnrichissement.enrichir).toHaveBeenCalledWith(identifiantTest);
      expect(energieEnrichissement.enrichir).toHaveBeenCalled();
    });

    it("devrait ne pas inclure enrichissementSourceId si enrichissement complet", async () => {
      // Arrange
      enrichissementRepository.findValidCache.mockResolvedValue(null);
      const site = createMockSite();
      setupAllMocksSuccess(site, {
        cadastreEnrichissement,
        energieEnrichissement,
        transportEnrichissement,
        urbanismeEnrichissement,
        risquesNaturelsEnrichissement,
        risquesTechnologiquesEnrichissement,
        georisquesEnrichissement,
        zonageOrchestrator,
        reseauChaleurEnrichissement,
      });
      enrichissementRepository.save.mockResolvedValue({});

      // Act
      await service.enrichir(identifiantTest);

      // Assert
      expect(enrichissementRepository.save).toHaveBeenCalledWith(
        expect.not.objectContaining({
          enrichissementSourceId: expect.any(String),
        }),
      );
    });
  });

  describe("essai de rayon ICPE", () => {
    const identifiantTest = "29232000AB0123";
    const options = { rayonIcpeMetres: 100 };

    const preparer = (): Site => {
      const site = createMockSite();
      setupAllMocksSuccess(site, {
        cadastreEnrichissement,
        energieEnrichissement,
        transportEnrichissement,
        urbanismeEnrichissement,
        risquesNaturelsEnrichissement,
        risquesTechnologiquesEnrichissement,
        georisquesEnrichissement,
        zonageOrchestrator,
        reseauChaleurEnrichissement,
      });
      return site;
    };

    it("transmet le rayon aux deux règles ICPE et le restitue", async () => {
      const site = preparer();

      const result = await service.enrichir(identifiantTest, undefined, undefined, false, options);

      expect(risquesTechnologiquesEnrichissement.enrichir).toHaveBeenCalledWith(site, options);
      expect(pollutionDetection.enrichir).toHaveBeenCalledWith(site, options);
      expect(result.rayonIcpeTest).toBe(100);
    });

    it("ne lit pas le cache, même s'il est chaud", async () => {
      preparer();
      enrichissementRepository.findValidCache.mockResolvedValue({
        id: "cached-id-123",
        donnees: createMockCachedEnrichissement(),
      });

      await service.enrichir(identifiantTest, undefined, undefined, false, options);

      expect(enrichissementRepository.findValidCache).not.toHaveBeenCalled();
      expect(cadastreEnrichissement.enrichir).toHaveBeenCalled();
    });

    it("n'enregistre rien : ni cache, ni journal, ni table attributaire", async () => {
      preparer();

      await service.enrichir(identifiantTest, undefined, undefined, false, options);

      expect(enrichissementRepository.save).not.toHaveBeenCalled();
      expect(attributaireService.rafraichirEnArrierePlan).not.toHaveBeenCalled();
    });

    it("n'enregistre pas non plus un essai en échec", async () => {
      cadastreEnrichissement.enrichir.mockResolvedValue({
        site: null,
        result: { success: false, sourcesUtilisees: [], sourcesEchouees: ["cadastre"] },
      });

      await expect(
        service.enrichir(identifiantTest, undefined, undefined, false, options),
      ).rejects.toThrow();
      expect(enrichissementRepository.save).not.toHaveBeenCalled();
    });

    it("laisse le marqueur absent hors essai", async () => {
      preparer();
      enrichissementRepository.findValidCache.mockResolvedValue(null);
      enrichissementRepository.save.mockResolvedValue({});

      const result = await service.enrichir(identifiantTest);

      expect(result.rayonIcpeTest).toBeUndefined();
      expect(pollutionDetection.enrichir).toHaveBeenCalledWith(expect.anything(), {});
    });
  });
});

// Helpers
function createMockSite(): Site {
  const site = new Site();
  site.identifiantParcelle = "29232000AB0123";
  site.codeInsee = "29232";
  site.commune = "Quimper";
  site.surfaceSite = 1000;
  site.coordonnees = { latitude: 48.0, longitude: -4.0 };
  site.geometrie = { type: "Polygon", coordinates: [] } as any;
  return site;
}

interface AllMocks {
  cadastreEnrichissement: ReturnType<typeof createMockCadastreEnrichissementService>;
  energieEnrichissement: ReturnType<typeof createMockEnergieEnrichissementService>;
  transportEnrichissement: ReturnType<typeof createMockTransportEnrichissementService>;
  urbanismeEnrichissement: ReturnType<typeof createMockUrbanismeEnrichissementService>;
  risquesNaturelsEnrichissement: ReturnType<typeof createMockRisquesNaturelsEnrichissementService>;
  risquesTechnologiquesEnrichissement: ReturnType<
    typeof createMockRisquesTechnologiquesEnrichissementService
  >;
  georisquesEnrichissement: ReturnType<typeof createMockGeoRisquesEnrichissementService>;
  zonageOrchestrator: ReturnType<typeof createMockZonageOrchestratorService>;
  reseauChaleurEnrichissement: ReturnType<typeof createMockReseauChaleurEnrichissementService>;
}

function setupAllMocksSuccess(site: Site, mocks: AllMocks): void {
  mocks.cadastreEnrichissement.enrichir.mockResolvedValue({
    site,
    result: { success: true, sourcesUtilisees: ["cadastre"], sourcesEchouees: [] },
  });
  mocks.energieEnrichissement.enrichir.mockResolvedValue({
    success: true,
    sourcesUtilisees: ["enedis"],
    sourcesEchouees: [],
  });
  mocks.reseauChaleurEnrichissement.enrichir.mockResolvedValue({
    success: true,
    sourcesUtilisees: ["France-Chaleur-Urbaine"],
    sourcesEchouees: [],
  });
  mocks.transportEnrichissement.enrichir.mockResolvedValue({
    success: true,
    sourcesUtilisees: ["transport"],
    sourcesEchouees: [],
  });
  mocks.urbanismeEnrichissement.enrichir.mockResolvedValue({
    success: true,
    sourcesUtilisees: ["overpass"],
    sourcesEchouees: [],
  });
  mocks.risquesNaturelsEnrichissement.enrichir.mockResolvedValue({
    success: true,
    sourcesUtilisees: ["rga"],
    sourcesEchouees: [],
  });
  mocks.risquesTechnologiquesEnrichissement.enrichir.mockResolvedValue({
    success: true,
    sourcesUtilisees: ["sis"],
    sourcesEchouees: [],
  });
  mocks.georisquesEnrichissement.enrichir.mockResolvedValue({
    result: { success: true, sourcesUtilisees: ["georisques"], sourcesEchouees: [] },
    data: undefined,
  });
  mocks.zonageOrchestrator.enrichir.mockResolvedValue({
    result: {
      success: true,
      sourcesUtilisees: ["API_CARTO_NATURE", "API_CARTO_GPU"],
      sourcesEchouees: [],
    },
    zonageEnvironnemental: "hors-zone",
    zonagePatrimonial: "non-concerne",
    zonageReglementaire: "zone-urbaine-u",
    evaluations: {
      environnemental: null,
      patrimonial: null,
      reglementaire: null,
    },
  });
}

function createMockCachedEnrichissement() {
  return {
    identifiantParcelle: "29232000AB0123",
    codeInsee: "29232",
    commune: "Quimper",
    surfaceSite: 1000,
    surfaceBati: 200,
    distanceRaccordementElectrique: 50,
    risqueRetraitGonflementArgile: RisqueRetraitGonflementArgile.AUCUN,
    risqueCavitesSouterraines: RisqueCavitesSouterraines.NON,
    risqueInondation: RisqueInondation.NON,
    coordonnees: { latitude: 48.0, longitude: -4.0 },
    geometrie: { type: "Polygon", coordinates: [] },
    siteEnCentreVille: false,
    distanceAutoroute: 5000,
    distanceTransportCommun: 500,
    proximiteCommercesServices: true,
    tauxLogementsVacants: 0.05,
    presenceRisquesTechnologiques: false,
    siteReferencePollue: false,
    zonageEnvironnemental: ZonageEnvironnemental.HORS_ZONE,
    zonageReglementaire: ZonageReglementaire.ZONE_URBAINE_U,
    zonagePatrimonial: ZonagePatrimonial.NON_CONCERNE,
    sourcesUtilisees: ["cadastre", "enedis", "transport"],
    champsManquants: [],
    sourcesEchouees: [],
  };
}
