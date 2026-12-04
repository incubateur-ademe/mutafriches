import { describe, it, expect, beforeEach, vi } from "vitest";
import type { AppConfig } from "../config";
import { ConservationService } from "./conservation.service";
import type { IdentifiantVisiteurRepository } from "./repositories/identifiant-visiteur.repository";

function creerService(dureeMois: number): {
  service: ConservationService;
  repository: {
    effacerDesEvenementsAnterieursA: ReturnType<typeof vi.fn>;
    effacerDesEvaluationsAnterieuresA: ReturnType<typeof vi.fn>;
  };
} {
  const repository = {
    effacerDesEvenementsAnterieursA: vi.fn().mockResolvedValue(12),
    effacerDesEvaluationsAnterieuresA: vi.fn().mockResolvedValue(3),
  };
  const config = { conservation: { identifiantVisiteurMois: dureeMois } } as AppConfig;
  const service = new ConservationService(
    repository as unknown as IdentifiantVisiteurRepository,
    config,
  );
  return { service, repository };
}

describe("ConservationService", () => {
  const maintenant = new Date("2026-12-04T03:00:00.000Z");

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("efface les identifiants des deux tables avant la date limite", async () => {
    const { service, repository } = creerService(25);

    const bilan = await service.purgerIdentifiantsVisiteurs(maintenant);

    const dateLimite = new Date("2024-11-04T03:00:00.000Z");
    expect(repository.effacerDesEvenementsAnterieursA).toHaveBeenCalledWith(dateLimite);
    expect(repository.effacerDesEvaluationsAnterieuresA).toHaveBeenCalledWith(dateLimite);
    expect(bilan).toEqual({
      dureeConservationMois: 25,
      dateLimite: "2024-11-04T03:00:00.000Z",
      evenements: 12,
      evaluations: 3,
    });
  });

  it("applique la durée configurée", async () => {
    const { service, repository } = creerService(13);

    const bilan = await service.purgerIdentifiantsVisiteurs(maintenant);

    expect(bilan.dateLimite).toBe("2025-11-04T03:00:00.000Z");
    expect(repository.effacerDesEvenementsAnterieursA).toHaveBeenCalledWith(
      new Date("2025-11-04T03:00:00.000Z"),
    );
  });
});
