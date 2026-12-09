import { describe, it, expect, vi, beforeEach } from "vitest";
import { SourceEnrichissement, isValidParcelId } from "@mutafriches/shared-types";
import type { EnrichissementService } from "../enrichissement/services/enrichissement.service";
import { SITES_TEMOINS, type SiteTemoin } from "./sites-temoins.config";
import { SitesTemoinsService, comparerTemoin } from "./sites-temoins.service";

const TEMOIN: SiteTemoin = {
  cle: "temoin-de-test",
  identifiant: "77305000AV0498",
  adresse: "Adresse de test",
  raison: "Test",
  attendus: [
    {
      champ: "zonageEnvironnemental",
      source: SourceEnrichissement.API_CARTO_NATURE,
      regle: { egal: "natura-2000" },
    },
    {
      champ: "risquesGeorisques.ppr.modelesProcedure",
      source: SourceEnrichissement.GEORISQUES_PPR,
      regle: { contient: "PPRN-I" },
    },
    {
      champ: "distanceReseauChaleur",
      source: SourceEnrichissement.FRANCE_CHALEUR_URBAINE,
      regle: { auPlus: 500 },
    },
  ],
};

const CONFORME = {
  zonageEnvironnemental: "natura-2000",
  risquesGeorisques: { ppr: { modelesProcedure: ["PPRN-I", "PPRT"] } },
  distanceReseauChaleur: 191,
  sourcesEchouees: [],
};

describe("comparerTemoin", () => {
  it("déclare conforme un enrichissement qui respecte chaque attendu", () => {
    expect(comparerTemoin(TEMOIN, CONFORME)).toEqual({
      statut: "conforme",
      ecarts: [],
      sourcesEnEchec: [],
    });
  });

  // Le cas des routes Nature en 404 : la source dit avoir réussi, la valeur est fausse
  it("relève un écart quand la source a répondu une autre valeur", () => {
    const resultat = comparerTemoin(TEMOIN, { ...CONFORME, zonageEnvironnemental: "hors-zone" });

    expect(resultat.statut).toBe("ecart");
    expect(resultat.ecarts).toEqual([
      {
        champ: "zonageEnvironnemental",
        source: "ApiCartoNature",
        attendu: '"natura-2000"',
        obtenu: '"hors-zone"',
      },
    ]);
  });

  it("relève un écart pour une liste sans la valeur, un seuil dépassé ou une valeur nulle", () => {
    const resultat = comparerTemoin(TEMOIN, {
      ...CONFORME,
      risquesGeorisques: { ppr: { modelesProcedure: [] } },
      distanceReseauChaleur: null,
    });

    expect(resultat.ecarts.map((ecart) => [ecart.champ, ecart.attendu, ecart.obtenu])).toEqual([
      ["risquesGeorisques.ppr.modelesProcedure", 'liste contenant "PPRN-I"', "[]"],
      ["distanceReseauChaleur", "au plus 500", "null"],
    ]);
  });

  // Un champ renommé dans le DTO ne doit pas passer pour une panne de la source
  it("relève un écart pour un champ absent alors que sa source a réussi", () => {
    const resultat = comparerTemoin(TEMOIN, { ...CONFORME, risquesGeorisques: {} });

    expect(resultat.statut).toBe("ecart");
    expect(resultat.ecarts[0].obtenu).toBe("champ absent");
  });

  it("ne juge pas un champ dont la source a échoué", () => {
    const resultat = comparerTemoin(TEMOIN, {
      ...CONFORME,
      zonageEnvironnemental: undefined,
      sourcesEchouees: ["ApiCartoNature"],
    });

    expect(resultat).toEqual({
      statut: "indetermine",
      ecarts: [],
      sourcesEnEchec: ["ApiCartoNature"],
    });
  });

  it("garde l'écart d'une source saine même si une autre a échoué", () => {
    const resultat = comparerTemoin(TEMOIN, {
      ...CONFORME,
      distanceReseauChaleur: 2400,
      sourcesEchouees: ["GeoRisques-PPR"],
    });

    expect(resultat.statut).toBe("ecart");
    expect(resultat.sourcesEnEchec).toEqual(["GeoRisques-PPR"]);
  });
});

describe("SitesTemoinsService", () => {
  let enrichirSansTrace: ReturnType<typeof vi.fn>;
  let service: SitesTemoinsService;

  beforeEach(() => {
    enrichirSansTrace = vi.fn();
    service = new SitesTemoinsService({ enrichirSansTrace } as unknown as EnrichissementService);
  });

  it("rejoue l'enrichissement sans trace de la parcelle du témoin", async () => {
    const temoin = SITES_TEMOINS[0];
    enrichirSansTrace.mockResolvedValueOnce({ sourcesEchouees: [] });

    const resultat = await service.verifier(temoin.cle);

    expect(enrichirSansTrace).toHaveBeenCalledWith(temoin.identifiant);
    expect(resultat?.cle).toBe(temoin.cle);
    expect(resultat?.statut).toBe("ecart");
  });

  it("renvoie null pour une clé hors du registre, sans rien enrichir", async () => {
    await expect(service.verifier("77305000AV0498")).resolves.toBeNull();
    expect(enrichirSansTrace).not.toHaveBeenCalled();
  });

  it("reste indéterminé, sans détail d'erreur, si l'enrichissement n'aboutit pas", async () => {
    enrichirSansTrace.mockRejectedValueOnce(new Error("ECONNRESET vers un hôte interne"));

    const resultat = await service.verifier(SITES_TEMOINS[0].cle);

    expect(resultat?.statut).toBe("indetermine");
    expect(resultat?.erreur).toBe("Enrichissement impossible");
  });
});

describe("SITES_TEMOINS", () => {
  it("a des clés uniques et des identifiants cadastraux valides", () => {
    const cles = SITES_TEMOINS.map((site) => site.cle);
    expect(new Set(cles).size).toBe(cles.length);
    for (const site of SITES_TEMOINS) {
      expect(site.cle).toMatch(/^[a-z0-9-]+$/);
      expect(isValidParcelId(site.identifiant), site.cle).toBe(true);
      expect(site.attendus.length, site.cle).toBeGreaterThan(0);
    }
  });

  it("rattache chaque attendu à une source d'enrichissement connue", () => {
    const sources = new Set<string>(Object.values(SourceEnrichissement));
    for (const attendu of SITES_TEMOINS.flatMap((site) => site.attendus)) {
      expect(sources.has(attendu.source), attendu.champ).toBe(true);
    }
  });

  // Chaque témoin rejoue une quarantaine d'appels externes par jour, dont la BDNB une fois par mois
  it("reste court : dix témoins au plus", () => {
    expect(SITES_TEMOINS.length).toBeLessThanOrEqual(10);
  });
});
