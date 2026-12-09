import { describe, it, expect, vi, beforeEach } from "vitest";
import { DatabaseService } from "../shared/database/database.service";
import {
  EchecsSourcesService,
  PLANCHER_APPELS,
  SEUIL_TAUX_ECHEC,
  classerEchecs,
  construireEchecsReels,
} from "./echecs-sources.service";

describe("classerEchecs", () => {
  it("ne conclut pas sous le plancher d'appels, même à 100 % d'échec", () => {
    expect(classerEchecs(PLANCHER_APPELS - 1, PLANCHER_APPELS - 1)).toBe("volume-insuffisant");
  });

  it("signale une source au seuil ou au-delà", () => {
    expect(classerEchecs(20, 6)).toBe("en-echec");
    expect(classerEchecs(137, 137)).toBe("en-echec");
  });

  // Taux relevés en production sur des sources saines : API Service Public, Lovac
  it("laisse passer les échecs structurels d'une source saine", () => {
    expect(classerEchecs(137, 12)).toBe("normal");
    expect(classerEchecs(20, 5)).toBe("normal");
  });
});

describe("construireEchecsReels", () => {
  it("calcule le taux, trie par source et rappelle la règle appliquée", () => {
    const echecs = construireEchecsReels([
      { source: "Lovac", appels: 137, echecs: 12 },
      { source: "GeoRisques-PPR", appels: 137, echecs: 137 },
      { source: "Jamais-appelee", appels: 0, echecs: 0 },
    ]);

    expect(echecs.fenetreHeures).toBe(24);
    expect(echecs.seuilTauxEchec).toBe(SEUIL_TAUX_ECHEC);
    expect(echecs.plancherAppels).toBe(PLANCHER_APPELS);
    expect(echecs.sources).toEqual([
      { source: "GeoRisques-PPR", appels: 137, echecs: 137, tauxEchec: 1, statut: "en-echec" },
      { source: "Lovac", appels: 137, echecs: 12, tauxEchec: 0.088, statut: "normal" },
    ]);
  });
});

describe("EchecsSourcesService", () => {
  let execute: ReturnType<typeof vi.fn>;
  let service: EchecsSourcesService;

  beforeEach(() => {
    execute = vi.fn();
    service = new EchecsSourcesService({ db: { execute } } as unknown as DatabaseService);
  });

  it("lit les appels réels de la fenêtre, pré-chauffe comprise", async () => {
    execute.mockResolvedValueOnce([{ source: "GeoRisques-OLD", appels: "40", echecs: "36" }]);

    const echecs = await service.mesurer();

    expect(echecs?.sources).toEqual([
      { source: "GeoRisques-OLD", appels: 40, echecs: 36, tauxEchec: 0.9, statut: "en-echec" },
    ]);
    const requete = JSON.stringify(execute.mock.calls[0][0]);
    expect(requete).toContain("enrichissement_source_id IS NULL");
    expect(requete).not.toContain("PREFETCH");
    // Aucune donnée de site ne sort de la requête
    expect(requete).not.toContain("identifiant_cadastral");
  });

  it("renvoie null sans lever si la lecture échoue", async () => {
    execute.mockRejectedValueOnce(new Error("connexion perdue"));

    await expect(service.mesurer()).resolves.toBeNull();
  });
});
