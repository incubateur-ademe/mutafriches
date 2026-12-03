import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException } from "@nestjs/common";
import { OrchestrateurService } from "./orchestrateur.service";
import { CalculService } from "./calcul.service";
import { EnrichissementService } from "../../enrichissement/services/enrichissement.service";
import { EvaluationRepository } from "../repositories/evaluation.repository";
import { AttributaireService } from "../../attributaire/attributaire.service";
import { Site } from "../entities/site.entity";
import { createMockEnrichissementService } from "../../enrichissement/__test-helpers__/enrichissement.mocks";
import {
  createMockCalculService,
  createMockEvaluationRepository,
} from "../__test-helpers__/evaluation.mocks";
import {
  DonneesComplementairesInputDto,
  PresenceEspecesProtegees,
  PresencePollution,
  PresenceZoneHumide,
  SourceUtilisation,
  TrameVerteEtBleue,
} from "@mutafriches/shared-types";
import {
  CHAMPS_MANQUANTS_PAYLOAD_PARTENAIRE,
  DONNEES_COMPLEMENTAIRES_COMPLETES,
  DONNEES_COMPLEMENTAIRES_PARTENAIRE_INCOMPLETES,
  DONNEES_ENRICHIES_PARTENAIRE,
} from "../__test-helpers__/calculer-mutabilite.fixtures";

describe("OrchestrateurService", () => {
  let service: OrchestrateurService;
  let enrichissementService: ReturnType<typeof createMockEnrichissementService>;
  let calculService: ReturnType<typeof createMockCalculService>;
  let evaluationRepository: ReturnType<typeof createMockEvaluationRepository>;
  let attributaireService: { rafraichirEnArrierePlan: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    const mockEnrichissement = createMockEnrichissementService();
    const mockCalcul = createMockCalculService();
    const mockRepository = createMockEvaluationRepository();
    const mockAttributaire = { rafraichirEnArrierePlan: vi.fn() };

    // Configuration par defaut du mock cache (pas de cache)
    mockRepository.findValidCache.mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrchestrateurService,
        { provide: EnrichissementService, useValue: mockEnrichissement },
        { provide: CalculService, useValue: mockCalcul },
        { provide: EvaluationRepository, useValue: mockRepository },
        { provide: AttributaireService, useValue: mockAttributaire },
      ],
    }).compile();

    service = module.get<OrchestrateurService>(OrchestrateurService);
    enrichissementService = mockEnrichissement;
    calculService = mockCalcul;
    evaluationRepository = mockRepository;
    attributaireService = mockAttributaire;
  });

  describe("enrichirSite", () => {
    it("devrait enrichir une parcelle via le service d'enrichissement", async () => {
      const input = { identifiant: "490055000AI0001" };
      const mockEnrichissement = {
        identifiantParcelle: "490055000AI0001",
        surfaceSite: 42780,
        surfaceBati: 6600,
        sourcesUtilisees: ["Cadastre", "BDNB"],
        fiabilite: 8.5,
      } as any;

      enrichissementService.enrichir.mockResolvedValue(mockEnrichissement);

      const result = await service.enrichirSite(input);

      expect(enrichissementService.enrichir).toHaveBeenCalledWith(input.identifiant);
      expect(result).toBe(mockEnrichissement);
    });
  });

  describe("calculerMutabilite", () => {
    it("devrait calculer la mutabilité avec des données enrichies", async () => {
      const mockEnrichissement = {
        identifiantParcelle: "490055000AI0001",
        surfaceSite: 10000,
        surfaceBati: 2000,
      } as any;

      const mockDonneesComplementaires = DONNEES_COMPLEMENTAIRES_COMPLETES;

      const input = {
        donneesEnrichies: mockEnrichissement,
        donneesComplementaires: mockDonneesComplementaires,
      };

      const mockResultatCalcul = {
        fiabilite: { note: 7.5, text: "Bonne" },
        resultats: [{ usage: "RESIDENTIEL", rang: 1, indiceMutabilite: 75 }],
      } as any;

      // Mock de Site.fromEnrichissement
      const mockSite = new Site();
      mockSite.identifiantParcelle = "490055000AI0001";
      vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
      vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue([]);

      calculService.calculer.mockResolvedValue(mockResultatCalcul);
      evaluationRepository.save.mockResolvedValue("eval-123");

      const result = await service.calculerMutabilite(input);

      expect(Site.fromEnrichissement).toHaveBeenCalledWith(
        mockEnrichissement,
        mockDonneesComplementaires,
      );
      expect(calculService.calculer).toHaveBeenCalledWith(mockSite, undefined);
      expect(evaluationRepository.save).toHaveBeenCalled();
      expect(result.evaluationId).toBe("eval-123");
      expect(attributaireService.rafraichirEnArrierePlan).toHaveBeenCalledWith(["490055000AI0001"]);
      expect(result.fiabilite).toEqual(mockResultatCalcul.fiabilite);
      expect(result.resultats).toEqual(mockResultatCalcul.resultats);
    });

    it("devrait lancer une erreur si les données enrichies manquent", async () => {
      const input = {
        donneesComplementaires: DONNEES_COMPLEMENTAIRES_COMPLETES,
      } as any;

      await expect(service.calculerMutabilite(input)).rejects.toThrow(BadRequestException);
    });

    it("devrait refuser un site incomplet avec un 400", async () => {
      const input = {
        donneesEnrichies: { identifiantParcelle: "123" },
        donneesComplementaires: DONNEES_COMPLEMENTAIRES_COMPLETES,
      } as any;

      const mockSite = new Site();
      vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
      vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue(["commune"]);

      await expect(service.calculerMutabilite(input)).rejects.toThrow(BadRequestException);
    });

    describe("données complémentaires incomplètes", () => {
      const input = {
        donneesEnrichies: DONNEES_ENRICHIES_PARTENAIRE,
        donneesComplementaires: DONNEES_COMPLEMENTAIRES_PARTENAIRE_INCOMPLETES,
      };

      it("devrait rejeter en 400 le payload partenaire du 28/07/2026", async () => {
        await expect(service.calculerMutabilite(input)).rejects.toThrow(BadRequestException);
      });

      it("devrait nommer exactement les champs manquants", async () => {
        const erreur = await service.calculerMutabilite(input).catch((e: unknown) => e);

        expect(erreur).toBeInstanceOf(BadRequestException);
        expect((erreur as BadRequestException).getResponse()).toMatchObject({
          code: "DONNEES_COMPLEMENTAIRES_INCOMPLETES",
          champsManquants: CHAMPS_MANQUANTS_PAYLOAD_PARTENAIRE,
        });
      });

      it("ne devrait toucher ni au cache, ni au calcul, ni à la persistance", async () => {
        await expect(service.calculerMutabilite(input)).rejects.toThrow(BadRequestException);

        expect(evaluationRepository.findValidCache).not.toHaveBeenCalled();
        expect(calculService.calculer).not.toHaveBeenCalled();
        expect(evaluationRepository.save).not.toHaveBeenCalled();
        expect(attributaireService.rafraichirEnArrierePlan).not.toHaveBeenCalled();
      });

      it("devrait rejeter sans TypeError quand le bloc complémentaire est absent", async () => {
        const erreur = await service
          .calculerMutabilite({ donneesEnrichies: DONNEES_ENRICHIES_PARTENAIRE } as never)
          .catch((e: unknown) => e);

        expect(erreur).toBeInstanceOf(BadRequestException);
        expect(
          ((erreur as BadRequestException).getResponse() as { champsManquants: string[] })
            .champsManquants,
        ).toHaveLength(9);
        expect(evaluationRepository.findValidCache).not.toHaveBeenCalled();
      });

      it("devrait accepter le payload complété par des ne-sait-pas", async () => {
        const mockSite = new Site();
        vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
        vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue([]);
        calculService.calculer.mockResolvedValue({
          fiabilite: { note: 5 },
          resultats: [],
        } as never);
        evaluationRepository.save.mockResolvedValue("eval-ok");

        const result = await service.calculerMutabilite({
          donneesEnrichies: DONNEES_ENRICHIES_PARTENAIRE,
          donneesComplementaires: {
            ...DONNEES_COMPLEMENTAIRES_PARTENAIRE_INCOMPLETES,
            trameVerteEtBleue: TrameVerteEtBleue.NE_SAIT_PAS,
            presenceEspecesProtegees: PresenceEspecesProtegees.NE_SAIT_PAS,
            presenceZoneHumide: PresenceZoneHumide.NE_SAIT_PAS,
          },
        });

        expect(result.evaluationId).toBe("eval-ok");
      });
    });

    describe("comparerMutabilite", () => {
      it("devrait rejeter en 400 des données complémentaires incomplètes", async () => {
        await expect(
          service.comparerMutabilite(
            {
              donneesEnrichies: DONNEES_ENRICHIES_PARTENAIRE,
              donneesComplementaires: DONNEES_COMPLEMENTAIRES_PARTENAIRE_INCOMPLETES,
            },
            ["v1.10", "v1.11"],
          ),
        ).rejects.toThrow(BadRequestException);

        expect(calculService.calculer).not.toHaveBeenCalled();
      });
    });

    it("devrait supporter le mode détaillé", async () => {
      const input = {
        donneesEnrichies: { identifiantParcelle: "123", surfaceSite: 10000 } as any,
        donneesComplementaires: DONNEES_COMPLEMENTAIRES_COMPLETES,
      };

      const options = { modeDetaille: true };

      const mockSite = new Site();
      vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
      vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue([]);

      const mockResultat = {
        fiabilite: { note: 5 },
        resultats: [],
      } as any;

      calculService.calculer.mockResolvedValue(mockResultat);
      evaluationRepository.save.mockResolvedValue("eval-456");

      await service.calculerMutabilite(input, options);

      expect(calculService.calculer).toHaveBeenCalledWith(mockSite, options);
    });
  });

  describe("evaluerSite", () => {
    it("devrait orchestrer enrichissement + calcul + sauvegarde", async () => {
      const identifiant = "490055000AI0001";
      const donneesComplementaires = DONNEES_COMPLEMENTAIRES_COMPLETES;

      const mockEnrichissement = {
        identifiantParcelle: identifiant,
        surfaceSite: 15000,
        surfaceBati: 3000,
      } as any;

      const mockMutabilite = {
        fiabilite: { note: 8 },
        resultats: [],
        evaluationId: "eval-789",
      } as any;

      enrichissementService.enrichir.mockResolvedValue(mockEnrichissement);

      // Mock de la méthode calculerMutabilite
      vi.spyOn(service, "calculerMutabilite").mockResolvedValue(mockMutabilite);

      evaluationRepository.save.mockResolvedValue("eval-final");

      const result = await service.evaluerSite(identifiant, donneesComplementaires);

      expect(enrichissementService.enrichir).toHaveBeenCalledWith(identifiant);
      expect(service.calculerMutabilite).toHaveBeenCalledWith({
        donneesEnrichies: mockEnrichissement,
        donneesComplementaires,
      });
      expect(result).toEqual({
        enrichissement: mockEnrichissement,
        mutabilite: mockMutabilite,
        evaluationId: "eval-final",
      });
    });
  });

  describe("recupererEvaluation", () => {
    it("devrait récupérer une évaluation par son ID", async () => {
      const evaluationId = "eval-123";
      const mockEvaluation = {
        id: evaluationId,
        identifiantParcelle: "490055000AI0001",
      } as any;

      evaluationRepository.findById.mockResolvedValue(mockEvaluation);

      const result = await service.recupererEvaluation(evaluationId);

      expect(evaluationRepository.findById).toHaveBeenCalledWith(evaluationId);
      expect(result).toBe(mockEvaluation);
    });

    it("devrait retourner null si l'évaluation n'existe pas", async () => {
      evaluationRepository.findById.mockResolvedValue(null);

      const result = await service.recupererEvaluation("inexistant");

      expect(result).toBeNull();
    });
  });

  describe("cache des evaluations", () => {
    const mockEnrichissement = {
      identifiantParcelle: "490055000AI0001",
      codeInsee: "49055",
      surfaceSite: 10000,
      surfaceBati: 2000,
    } as any;

    const mockDonneesComplementaires: DonneesComplementairesInputDto =
      DONNEES_COMPLEMENTAIRES_COMPLETES;

    it("devrait utiliser le cache si une evaluation valide existe", async () => {
      const cachedResultats = {
        fiabilite: { note: 8, text: "Tres bonne" },
        resultats: [{ usage: "RESIDENTIEL", rang: 1, indiceMutabilite: 80 }],
      };

      const cachedEvaluation = {
        id: "cached-eval-123",
        resultats: cachedResultats,
        donneesEnrichissement: mockEnrichissement,
        donneesComplementaires: mockDonneesComplementaires,
      };

      evaluationRepository.findValidCache.mockResolvedValue(cachedEvaluation);
      evaluationRepository.save.mockResolvedValue("new-eval-456");

      const input = {
        donneesEnrichies: mockEnrichissement,
        donneesComplementaires: mockDonneesComplementaires,
      };

      const result = await service.calculerMutabilite(input);

      // Verifie que le cache a ete consulte
      expect(evaluationRepository.findValidCache).toHaveBeenCalledWith(
        mockEnrichissement.identifiantParcelle,
        mockDonneesComplementaires,
      );

      // Verifie que le calcul n'a PAS ete effectue
      expect(calculService.calculer).not.toHaveBeenCalled();

      // Verifie que save a ete appele avec l'id source pour tracabilite
      expect(evaluationRepository.save).toHaveBeenCalled();
      const saveCall = evaluationRepository.save.mock.calls[0] as [any, string];
      expect(saveCall[1]).toBe("cached-eval-123");
      expect(attributaireService.rafraichirEnArrierePlan).toHaveBeenCalledWith([
        mockEnrichissement.identifiantParcelle,
      ]);

      // Verifie le resultat
      expect(result.fiabilite).toEqual(cachedResultats.fiabilite);
      expect(result.resultats).toEqual(cachedResultats.resultats);
      expect(result.evaluationId).toBe("new-eval-456");
    });

    it("ne devrait PAS utiliser le cache en mode détaillé (le détail n'est pas mis en cache)", async () => {
      // Même avec un cache valide, une demande détaillée doit recalculer pour renvoyer detailsCalcul.
      evaluationRepository.findValidCache.mockResolvedValue({
        id: "cached-eval-123",
        resultats: { fiabilite: { note: 8, text: "Tres bonne" }, resultats: [] },
        donneesEnrichissement: mockEnrichissement,
        donneesComplementaires: mockDonneesComplementaires,
      } as any);

      const mockResultatDetaille = {
        fiabilite: { note: 7.5, text: "Bonne" },
        resultats: [
          {
            usage: "RESIDENTIEL",
            rang: 1,
            indiceMutabilite: 75,
            detailsCalcul: { totalAvantages: 5, totalContraintes: 3 },
          },
        ],
      } as any;

      const mockSite = new Site();
      mockSite.identifiantParcelle = "490055000AI0001";
      vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
      vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue([]);
      calculService.calculer.mockResolvedValue(mockResultatDetaille);
      evaluationRepository.save.mockResolvedValue("eval-detaille");

      const result = await service.calculerMutabilite(
        {
          donneesEnrichies: mockEnrichissement,
          donneesComplementaires: mockDonneesComplementaires,
        },
        { modeDetaille: true },
      );

      // Cache court-circuité (non consulté) et calcul détaillé effectué
      expect(evaluationRepository.findValidCache).not.toHaveBeenCalled();
      expect(calculService.calculer).toHaveBeenCalledWith(mockSite, { modeDetaille: true });
      expect(result.resultats).toEqual(mockResultatDetaille.resultats);
    });

    it("devrait effectuer le calcul complet si pas de cache", async () => {
      evaluationRepository.findValidCache.mockResolvedValue(null);

      const mockResultatCalcul = {
        fiabilite: { note: 7.5, text: "Bonne" },
        resultats: [{ usage: "RESIDENTIEL", rang: 1, indiceMutabilite: 75 }],
      } as any;

      const mockSite = new Site();
      mockSite.identifiantParcelle = "490055000AI0001";
      vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
      vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue([]);

      calculService.calculer.mockResolvedValue(mockResultatCalcul);
      evaluationRepository.save.mockResolvedValue("eval-new");

      const input = {
        donneesEnrichies: mockEnrichissement,
        donneesComplementaires: mockDonneesComplementaires,
      };

      const result = await service.calculerMutabilite(input);

      // Verifie que le cache a ete consulte
      expect(evaluationRepository.findValidCache).toHaveBeenCalled();

      // Verifie que le calcul a ete effectue
      expect(calculService.calculer).toHaveBeenCalledWith(mockSite, undefined);

      // Verifie que save a ete appele SANS id source
      expect(evaluationRepository.save).toHaveBeenCalled();
      const saveCall = evaluationRepository.save.mock.calls[0] as [any, string | undefined];
      expect(saveCall[1]).toBeUndefined();

      expect(result.evaluationId).toBe("eval-new");
    });

    describe("enrichissement d'essai (rayon ICPE)", () => {
      const mockResultatCalcul = {
        fiabilite: { note: 7.5, text: "Bonne" },
        resultats: [{ usage: "RESIDENTIEL", rang: 1, indiceMutabilite: 75 }],
      } as any;

      const preparer = (): { donneesEnrichies: any; donneesComplementaires: any } => {
        const mockSite = new Site();
        mockSite.identifiantParcelle = "490055000AI0001";
        vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
        vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue([]);
        calculService.calculer.mockResolvedValue(mockResultatCalcul);
        evaluationRepository.save.mockResolvedValue("eval-new");

        return {
          donneesEnrichies: { ...mockEnrichissement, rayonIcpeTest: 100 },
          donneesComplementaires: mockDonneesComplementaires,
        };
      };

      afterEach(() => {
        vi.unstubAllEnvs();
      });

      it("calcule sans cache ni persistance en staging", async () => {
        vi.stubEnv("NODE_ENV", "staging");
        evaluationRepository.findValidCache.mockResolvedValue({
          id: "eval-cache",
          resultats: mockResultatCalcul,
        });

        const result = await service.calculerMutabilite(preparer());

        expect(evaluationRepository.findValidCache).not.toHaveBeenCalled();
        expect(calculService.calculer).toHaveBeenCalled();
        expect(evaluationRepository.save).not.toHaveBeenCalled();
        expect(attributaireService.rafraichirEnArrierePlan).not.toHaveBeenCalled();
        expect(result.evaluationId).toBeUndefined();
        expect(result.resultats).toEqual(mockResultatCalcul.resultats);
      });

      it("ignore le marqueur en production : parcours normal", async () => {
        vi.stubEnv("NODE_ENV", "production");

        const result = await service.calculerMutabilite(preparer());

        expect(evaluationRepository.findValidCache).toHaveBeenCalled();
        expect(evaluationRepository.save).toHaveBeenCalled();
        expect(result.evaluationId).toBe("eval-new");
      });
    });

    it("devrait propager le visitorId à l'évaluation sauvegardée (calcul complet)", async () => {
      evaluationRepository.findValidCache.mockResolvedValue(null);

      const mockSite = new Site();
      mockSite.identifiantParcelle = "490055000AI0001";
      vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
      vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue([]);

      calculService.calculer.mockResolvedValue({
        fiabilite: { note: 7.5, text: "Bonne" },
        resultats: [],
      } as any);
      evaluationRepository.save.mockResolvedValue("eval-new");

      const input = {
        donneesEnrichies: mockEnrichissement,
        donneesComplementaires: mockDonneesComplementaires,
        visitorId: "550e8400-e29b-41d4-a716-446655440000",
      };

      await service.calculerMutabilite(input);

      const saveCall = evaluationRepository.save.mock.calls[0] as [
        { visitorId?: string },
        ...any[],
      ];
      expect(saveCall[0].visitorId).toBe("550e8400-e29b-41d4-a716-446655440000");
    });

    it("devrait propager le visitorId à l'évaluation sauvegardée (cache hit)", async () => {
      const cachedEvaluation = {
        id: "cached-eval-123",
        resultats: { fiabilite: { note: 8 }, resultats: [] },
        donneesEnrichissement: mockEnrichissement,
        donneesComplementaires: mockDonneesComplementaires,
      };

      evaluationRepository.findValidCache.mockResolvedValue(cachedEvaluation);
      evaluationRepository.save.mockResolvedValue("new-eval-456");

      const input = {
        donneesEnrichies: mockEnrichissement,
        donneesComplementaires: mockDonneesComplementaires,
        visitorId: "550e8400-e29b-41d4-a716-446655440000",
      };

      await service.calculerMutabilite(input);

      const saveCall = evaluationRepository.save.mock.calls[0] as [
        { visitorId?: string },
        ...any[],
      ];
      expect(saveCall[0].visitorId).toBe("550e8400-e29b-41d4-a716-446655440000");
    });

    describe("origine de l'appel (décompte par intégrateur)", () => {
      // Valeur détectée pour l'extension QGIS d'une structure déclarée (ADR-0055) : c'est elle
      // qui doit se retrouver dans evaluations.integrateur pour que l'appel soit compté.
      const origineQgis = {
        source: SourceUtilisation.API_DIRECTE,
        integrateur: "qgis:metropole-x.fr",
      };
      const input = {
        donneesEnrichies: mockEnrichissement,
        donneesComplementaires: mockDonneesComplementaires,
      };

      function origineSauvegardee(): unknown {
        const appel = evaluationRepository.save.mock.calls[0] as [{ origine: unknown }, ...any[]];
        return appel[0].origine;
      }

      it("enregistre l'origine de l'extension QGIS sur un calcul complet", async () => {
        evaluationRepository.findValidCache.mockResolvedValue(null);
        const mockSite = new Site();
        mockSite.identifiantParcelle = "490055000AI0001";
        vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
        vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue([]);
        calculService.calculer.mockResolvedValue({
          fiabilite: { note: 7.5, text: "Bonne" },
          resultats: [],
        } as any);
        evaluationRepository.save.mockResolvedValue("eval-new");

        await service.calculerMutabilite(input, { origine: origineQgis });

        expect(origineSauvegardee()).toEqual(origineQgis);
      });

      it("enregistre aussi l'origine quand le résultat vient du cache", async () => {
        evaluationRepository.findValidCache.mockResolvedValue({
          id: "cached-eval-123",
          resultats: { fiabilite: { note: 8 }, resultats: [] },
          donneesEnrichissement: mockEnrichissement,
          donneesComplementaires: mockDonneesComplementaires,
        });
        evaluationRepository.save.mockResolvedValue("new-eval-456");

        await service.calculerMutabilite(input, { origine: origineQgis });

        // Un appel servi par le cache reste un appel de l'intégrateur : il est enregistré
        // avec son origine, rattaché à l'évaluation source.
        expect(origineSauvegardee()).toEqual(origineQgis);
        expect(evaluationRepository.save.mock.calls[0][1]).toBe("cached-eval-123");
      });

      it("retombe sur API_DIRECTE sans intégrateur quand aucune origine n'est transmise", async () => {
        evaluationRepository.findValidCache.mockResolvedValue({
          id: "cached-eval-123",
          resultats: { fiabilite: { note: 8 }, resultats: [] },
          donneesEnrichissement: mockEnrichissement,
          donneesComplementaires: mockDonneesComplementaires,
        });
        evaluationRepository.save.mockResolvedValue("new-eval-456");

        await service.calculerMutabilite(input);

        expect(origineSauvegardee()).toEqual({ source: SourceUtilisation.API_DIRECTE });
      });
    });

    it("devrait effectuer le calcul si donnees complementaires contiennent 'je ne sais pas'", async () => {
      // findValidCache retourne null car il detecte "je ne sais pas"
      evaluationRepository.findValidCache.mockResolvedValue(null);

      const donneesAvecJeNeSaisPas: DonneesComplementairesInputDto = {
        ...mockDonneesComplementaires,
        presencePollution: PresencePollution.NE_SAIT_PAS,
      };

      const mockResultatCalcul = {
        fiabilite: { note: 6, text: "Moyenne" },
        resultats: [],
      } as any;

      const mockSite = new Site();
      vi.spyOn(Site, "fromEnrichissement").mockReturnValue(mockSite);
      vi.spyOn(mockSite, "champsEssentielsManquants").mockReturnValue([]);

      calculService.calculer.mockResolvedValue(mockResultatCalcul);
      evaluationRepository.save.mockResolvedValue("eval-new");

      const input = {
        donneesEnrichies: mockEnrichissement,
        donneesComplementaires: donneesAvecJeNeSaisPas,
      };

      await service.calculerMutabilite(input);

      // Le calcul doit etre effectue car "je ne sais pas" invalide le cache
      expect(calculService.calculer).toHaveBeenCalled();
    });
  });
});
