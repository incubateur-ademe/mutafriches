import { describe, it, expect, beforeEach, vi } from "vitest";
import { of, throwError } from "rxjs";
import { HttpService } from "@nestjs/axios";
import { PprService } from "./ppr.service";
import { GEORISQUES_SOURCES } from "../georisques.constants";

const page = (content: Record<string, unknown>[]): { data: Record<string, unknown> } => ({
  data: {
    totalElements: content.length,
    totalPages: content.length > 0 ? 1 : 0,
    pageNumber: 0,
    pageSize: 100,
    content,
  },
});

// Réponse relevée sur l'API le 08/12/2026 pour Montereau-Fault-Yonne (2.9641, 48.3853)
const PPRI_MONTEREAU = {
  idGaspar: "77DDT19990007",
  libPpr: "PPRI Seine de Montereau àThomery",
  modeleProcedure: "PPRN-I",
  libBassinRisques: "Seine - Loing",
  etatRevision: false,
  supExists: true,
  zonageReglementaire: {
    zoneRegExists: true,
    listTypeReg: [{ code: "02", libelle: "Prescriptions", nom: "zone bleu clair", codeZone: "6" }],
  },
  departementPilote: { codeDepartementPilote: "77", libelleDepartementPilote: "SEINE-ET-MARNE" },
  dateModification: "20/02/2025",
  listePprRevises: [],
};
const PPRT = {
  idGaspar: "69DDT20200002",
  libPpr: "Vallée de la chimie",
  modeleProcedure: "PPRT",
  etatRevision: false,
  zonageReglementaire: { zoneRegExists: true, listTypeReg: null },
  dateModification: "10/04/2025",
};
const PPRN_MVT = { ...PPRI_MONTEREAU, idGaspar: "01DDT19950008", modeleProcedure: "PPRN-Mvt" };

describe("PprService", () => {
  let service: PprService;
  let httpGet: ReturnType<typeof vi.fn>;

  // Répond selon la route appelée : /gaspar/pprn, /gaspar/pprt ou /gaspar/pprm
  const repondre = (parRoute: Record<string, Record<string, unknown>[]>): void => {
    httpGet.mockImplementation((url: string) => {
      const route = url.slice(url.lastIndexOf("/") + 1);
      return of(page(parRoute[route] ?? []));
    });
  };

  beforeEach(() => {
    httpGet = vi.fn();
    service = new PprService({ get: httpGet } as unknown as HttpService);
  });

  it("interroge les trois familles avec le point, sans rayon", async () => {
    repondre({});

    await service.getPpr({ latitude: 48.3853, longitude: 2.9641 });

    const appels = httpGet.mock.calls as [
      string,
      { params: Record<string, unknown>; timeout: number },
    ][];
    expect(appels.map(([url]) => url.slice(url.indexOf("/gaspar")))).toEqual([
      "/gaspar/pprn",
      "/gaspar/pprt",
      "/gaspar/pprm",
    ]);
    for (const [, options] of appels) {
      expect(options.params).toMatchObject({ longitude: 2.9641, latitude: 48.3853 });
      expect(options.params).not.toHaveProperty("rayon");
      expect(options.params).not.toHaveProperty("latlon");
      expect(options.timeout).toBeGreaterThan(0);
    }
  });

  it("n'interroge que les familles demandées", async () => {
    repondre({});

    await service.getPpr({ latitude: 48.3853, longitude: 2.9641, familles: ["naturel"] });

    expect(httpGet).toHaveBeenCalledTimes(1);
    expect((httpGet.mock.calls[0] as [string])[0].endsWith("/gaspar/pprn")).toBe(true);
  });

  it("normalise un PPR inondation et la zone réglementaire du point", async () => {
    repondre({ pprn: [PPRI_MONTEREAU] });

    const res = await service.getPpr({ latitude: 48.3853, longitude: 2.9641 });

    expect(res.success).toBe(true);
    expect(res.source).toBe(GEORISQUES_SOURCES.PPR);
    expect(res.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(res.data).toMatchObject({
      exposition: true,
      expositionInondation: true,
      nombrePpr: 1,
      modelesProcedure: ["PPRN-I"],
    });
    expect(res.data?.ppr[0]).toEqual({
      idGaspar: "77DDT19990007",
      nom: "PPRI Seine de Montereau àThomery",
      famille: "naturel",
      modeleProcedure: "PPRN-I",
      concerneInondation: true,
      enRevision: false,
      zonesReglementaires: [{ code: "02", libelle: "Prescriptions", nom: "zone bleu clair" }],
      dateModification: "20/02/2025",
    });
  });

  it.each(["PPRN-I", "PPRN-L", "PPRN-Multi"])("compte %s comme PPR inondation", async (modele) => {
    repondre({ pprn: [{ ...PPRI_MONTEREAU, modeleProcedure: modele }] });

    const res = await service.getPpr({ latitude: 48.3853, longitude: 2.9641 });

    expect(res.data?.expositionInondation).toBe(true);
  });

  it("ne compte ni un PPR technologique ni un PPR mouvement de terrain comme inondation", async () => {
    repondre({ pprn: [PPRN_MVT], pprt: [PPRT] });

    const res = await service.getPpr({ latitude: 45.704, longitude: 4.8357 });

    expect(res.data?.exposition).toBe(true);
    expect(res.data?.expositionInondation).toBe(false);
    expect(res.data?.nombrePpr).toBe(2);
    expect(res.data?.ppr.map((p) => p.famille)).toEqual(["naturel", "technologique"]);
    expect(res.data?.ppr[1].zonesReglementaires).toEqual([]);
  });

  it("réussit sans exposition quand aucun PPR ne couvre le point", async () => {
    repondre({});

    const res = await service.getPpr({ latitude: 48.394, longitude: 2.955 });

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      exposition: false,
      expositionInondation: false,
      nombrePpr: 0,
      ppr: [],
    });
  });

  it("échoue en entier si une famille ne répond pas", async () => {
    httpGet.mockImplementation((url: string) =>
      url.endsWith("/gaspar/pprt")
        ? throwError(() => new Error("Request failed with status code 404"))
        : of(page([PPRI_MONTEREAU])),
    );

    const res = await service.getPpr({ latitude: 48.3853, longitude: 2.9641 });

    expect(res.success).toBe(false);
    expect(res.error).toContain("404");
    expect(res.data).toBeUndefined();
    expect(res.source).toBe(GEORISQUES_SOURCES.PPR);
  });

  it("échoue sur une réponse sans liste de plans", async () => {
    httpGet.mockReturnValue(of({ data: { status: 404, error: "Not Found" } }));

    const res = await service.getPpr({ latitude: 48.3853, longitude: 2.9641 });

    expect(res.success).toBe(false);
    expect(res.error).toContain("inattendue");
  });
});
