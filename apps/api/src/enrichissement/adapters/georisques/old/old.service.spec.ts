import { describe, it, expect, beforeEach, vi } from "vitest";
import { of, throwError } from "rxjs";
import { HttpService } from "@nestjs/axios";
import { OldService } from "./old.service";
import { GEORISQUES_SOURCES } from "../georisques.constants";

// Réponses relevées sur l'API le 08/12/2026 (Langlade pour l'obligation, Montereau pour l'absence)
const OBLIGATION = [
  {
    commune: { code: "30138", nom: "LANGLADE" },
    coordonnees: { latitude: 43.802, longitude: 4.2559 },
    risque: { url: "https://www.gard.gouv.fr/debroussaillement", "Date approbation": "2025-03-28" },
    zoneUrbaine: true,
  },
];
const SANS_RESULTAT = {
  results: 0,
  page: 0,
  total_pages: 0,
  data: null,
  response_code: 404,
  message: "Pas de résultat trouvé",
  next: null,
  previous: null,
};
const ROUTE_ABSENTE = {
  timestamp: "2026-12-08T17:02:37.958+00:00",
  status: 404,
  error: "Not Found",
  message: "No endpoint GET /api/v1/old.",
  path: "/api/v1/old",
};

describe("OldService", () => {
  let service: OldService;
  let httpGet: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    httpGet = vi.fn();
    service = new OldService({ get: httpGet } as unknown as HttpService);
  });

  it("interroge /old avec le point en longitude,latitude et accepte le 404", async () => {
    httpGet.mockReturnValue(of({ status: 200, data: OBLIGATION }));

    await service.getOld({ latitude: 43.8, longitude: 4.254 });

    const [url, options] = httpGet.mock.calls[0] as [
      string,
      {
        params: Record<string, unknown>;
        timeout: number;
        validateStatus: (s: number) => boolean;
      },
    ];
    expect(url.endsWith("/old")).toBe(true);
    expect(options.params).toEqual({ latlon: "4.254,43.8" });
    expect(options.timeout).toBeGreaterThan(0);
    expect(options.validateStatus(200)).toBe(true);
    expect(options.validateStatus(404)).toBe(true);
    expect(options.validateStatus(400)).toBe(false);
    expect(options.validateStatus(500)).toBe(false);
  });

  it("signale l'obligation quand l'API renvoie une fiche", async () => {
    httpGet.mockReturnValue(of({ status: 200, data: OBLIGATION }));

    const res = await service.getOld({ latitude: 43.8, longitude: 4.254 });

    expect(res.success).toBe(true);
    expect(res.source).toBe(GEORISQUES_SOURCES.OLD);
    expect(res.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(res.data).toMatchObject({
      exposition: true,
      commune: "LANGLADE",
      codeInsee: "30138",
      dateApprobation: "2025-03-28",
    });
  });

  it("traite le 404 « Pas de résultat trouvé » comme une absence d'obligation", async () => {
    httpGet.mockReturnValue(of({ status: 404, data: SANS_RESULTAT }));

    const res = await service.getOld({ latitude: 48.3853, longitude: 2.9641 });

    expect(res.success).toBe(true);
    expect(res.data?.exposition).toBe(false);
  });

  it("échoue sur un 404 de route retirée", async () => {
    httpGet.mockReturnValue(of({ status: 404, data: ROUTE_ABSENTE }));

    const res = await service.getOld({ latitude: 48.3853, longitude: 2.9641 });

    expect(res.success).toBe(false);
    expect(res.error).toContain("404");
    expect(res.data).toBeUndefined();
  });

  it("retourne une erreur sans lever d'exception si l'appel échoue", async () => {
    httpGet.mockReturnValue(throwError(() => new Error("timeout of 5000ms exceeded")));

    const res = await service.getOld({ latitude: 48.3853, longitude: 2.9641 });

    expect(res.success).toBe(false);
    expect(res.error).toContain("timeout");
    expect(res.source).toBe(GEORISQUES_SOURCES.OLD);
  });
});
