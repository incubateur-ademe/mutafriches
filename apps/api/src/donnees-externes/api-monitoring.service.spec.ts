import { describe, it, expect, vi, beforeEach } from "vitest";
import { of, throwError } from "rxjs";
import { HttpService } from "@nestjs/axios";
import type { AxiosResponse } from "axios";
import type {
  ApiHealthItem,
  ApiHealthStatus,
  ApiMonitoringSnapshot,
} from "@mutafriches/shared-types";
import { ApiMonitoringService } from "./api-monitoring.service";
import { DatabaseService } from "../shared/database/database.service";
import { API_MONITORING_ENTRIES } from "./api-monitoring.config";
import { construireEchecsReels, type EchecsSourcesService } from "./echecs-sources.service";

function createMockDatabaseService() {
  return {
    db: {
      execute: vi.fn(),
    },
  } as unknown as DatabaseService;
}

function createMockHttpService() {
  return {
    get: vi.fn(),
    post: vi.fn(),
  } as unknown as HttpService;
}

function axiosOk(data: unknown = {}): AxiosResponse {
  return {
    data,
    status: 200,
    statusText: "OK",
    headers: {},
    config: {} as never,
  } as AxiosResponse;
}

// Réponse 200 dont le corps a la forme attendue par la sonde visée
function reponseConforme(url: string) {
  const entry = API_MONITORING_ENTRIES.find((e) => e.healthCheckUrl === url);
  if (!entry) return of(axiosOk());
  const corps = entry.reponseAttendue === "tableau" ? [] : { [entry.reponseAttendue.cle]: [] };
  return of(axiosOk(corps));
}

function axiosError(status: number): AxiosResponse {
  return {
    data: {},
    status,
    statusText: "ERR",
    headers: {},
    config: {} as never,
  } as AxiosResponse;
}

describe("ApiMonitoringService", () => {
  let service: ApiMonitoringService;
  let httpService: HttpService;
  let databaseService: DatabaseService;
  let echecsSources: { mesurer: ReturnType<typeof vi.fn> };
  let dbExecute: ReturnType<typeof vi.fn>;
  let httpGet: ReturnType<typeof vi.fn>;
  let httpPost: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    httpService = createMockHttpService();
    databaseService = createMockDatabaseService();
    dbExecute = databaseService.db.execute as ReturnType<typeof vi.fn>;
    httpGet = httpService.get as ReturnType<typeof vi.fn>;
    httpPost = httpService.post as ReturnType<typeof vi.fn>;
    echecsSources = { mesurer: vi.fn().mockResolvedValue(null) };
    service = new ApiMonitoringService(
      httpService,
      databaseService,
      echecsSources as unknown as EchecsSourcesService,
    );
    // Par défaut, db.execute renvoie un succès vide
    dbExecute.mockResolvedValue([]);
  });

  describe("getLatestSnapshot", () => {
    /** Mesure stockée pour une entrée réelle du registre */
    const mesureStockee = (key: string, status: ApiHealthStatus = "up"): ApiHealthItem => ({
      key,
      name: "Libellé périmé",
      category: "Catégorie périmée",
      description: "Description périmée",
      docUrl: "https://exemple.invalid",
      adapterFile: "ancien/chemin.ts",
      baseUrl: "https://exemple.invalid",
      healthCheckUrl: "https://exemple.invalid/ping",
      status,
      httpStatus: 200,
      responseTimeMs: 120,
      error: null,
    });

    it("liste tout le registre en 'non-teste' si aucune ligne en base", async () => {
      dbExecute.mockResolvedValueOnce([]);

      const result = await service.getLatestSnapshot();

      expect(result.checkedAt).toBeNull();
      expect(result.apis).toHaveLength(API_MONITORING_ENTRIES.length);
      expect(result.apis.every((a) => a.status === "non-teste")).toBe(true);
      expect(result.summary).toEqual({
        up: 0,
        slow: 0,
        down: 0,
        nonTeste: API_MONITORING_ENTRIES.length,
      });
    });

    it("reprend la mesure stockée pour les entrées déjà vérifiées", async () => {
      const premiere = API_MONITORING_ENTRIES[0];
      const stored: ApiMonitoringSnapshot = {
        checkedAt: "2026-05-22T05:00:00.000Z",
        apis: [mesureStockee(premiere.key, "slow")],
        summary: { up: 0, slow: 1, down: 0, nonTeste: 0 },
      };
      dbExecute.mockResolvedValueOnce([{ data: stored, checked_at: new Date() }]);

      const result = await service.getLatestSnapshot();
      const mesuree = result.apis.find((a) => a.key === premiere.key);

      expect(result.checkedAt).toBe("2026-05-22T05:00:00.000Z");
      expect(mesuree?.status).toBe("slow");
      expect(mesuree?.responseTimeMs).toBe(120);
      expect(result.summary.slow).toBe(1);
      expect(result.summary.nonTeste).toBe(API_MONITORING_ENTRIES.length - 1);
    });

    // Le registre fait foi : un libellé ou une catégorie corrigés ne doivent pas attendre
    // le prochain cycle pour apparaître.
    it("prend les métadonnées dans le registre, pas dans le snapshot", async () => {
      const premiere = API_MONITORING_ENTRIES[0];
      const stored: ApiMonitoringSnapshot = {
        checkedAt: "2026-05-22T05:00:00.000Z",
        apis: [mesureStockee(premiere.key)],
        summary: { up: 1, slow: 0, down: 0, nonTeste: 0 },
      };
      dbExecute.mockResolvedValueOnce([{ data: stored, checked_at: new Date() }]);

      const result = await service.getLatestSnapshot();
      const mesuree = result.apis.find((a) => a.key === premiere.key);

      expect(mesuree?.name).toBe(premiere.name);
      expect(mesuree?.category).toBe(premiere.category);
      expect(mesuree?.adapterFile).toBe(premiere.adapterFile);
    });

    it("restitue le taux d'échec réel stocké, null pour un snapshot antérieur", async () => {
      const echecsReels = construireEchecsReels([
        { source: "GeoRisques-PPR", appels: 40, echecs: 38 },
      ]);
      const stored: ApiMonitoringSnapshot = {
        checkedAt: "2026-12-09T05:00:00.000Z",
        apis: [],
        summary: { up: 0, slow: 0, down: 0, nonTeste: 0 },
        echecsReels,
      };
      dbExecute.mockResolvedValueOnce([{ data: stored, checked_at: new Date() }]);
      expect((await service.getLatestSnapshot()).echecsReels).toEqual(echecsReels);

      dbExecute.mockResolvedValueOnce([
        { data: { ...stored, echecsReels: undefined }, checked_at: new Date() },
      ]);
      expect((await service.getLatestSnapshot()).echecsReels).toBeNull();
    });

    it("écarte une entrée présente au snapshot mais retirée du registre", async () => {
      const stored: ApiMonitoringSnapshot = {
        checkedAt: "2026-05-22T05:00:00.000Z",
        apis: [mesureStockee("source-retiree-du-registre")],
        summary: { up: 1, slow: 0, down: 0, nonTeste: 0 },
      };
      dbExecute.mockResolvedValueOnce([{ data: stored, checked_at: new Date() }]);

      const result = await service.getLatestSnapshot();

      expect(result.apis.map((a) => a.key)).not.toContain("source-retiree-du-registre");
      expect(result.apis).toHaveLength(API_MONITORING_ENTRIES.length);
    });

    it("liste le registre en 'non-teste' en cas d'erreur DB", async () => {
      dbExecute.mockRejectedValueOnce(new Error("Connection refused"));

      const result = await service.getLatestSnapshot();

      expect(result.checkedAt).toBeNull();
      expect(result.apis.every((a) => a.status === "non-teste")).toBe(true);
    });
  });

  describe("runHealthCheck", () => {
    it("classe une réponse 200 rapide comme 'up'", async () => {
      httpGet.mockImplementation(reponseConforme);
      httpPost.mockImplementation(reponseConforme);

      const result = await service.runHealthCheck();

      // Au moins une entrée doit être up (toutes répondent 200 instantanément avec le mock)
      expect(result.summary.up).toBeGreaterThan(0);
      expect(result.summary.down).toBe(0);
      expect(result.apis.every((a) => a.status === "up")).toBe(true);
    });

    it("classe une réponse 5xx comme 'down'", async () => {
      httpGet.mockReturnValue(of(axiosError(503)));
      httpPost.mockReturnValue(of(axiosError(503)));

      const result = await service.runHealthCheck();

      expect(result.summary.down).toBe(API_MONITORING_ENTRIES.length);
      expect(result.summary.up).toBe(0);
      expect(result.apis.every((a) => a.status === "down")).toBe(true);
      expect(result.apis[0].error).toContain("HTTP 503");
    });

    it("classe une réponse 4xx comme 'down' (route retirée ou requête refusée)", async () => {
      httpGet.mockReturnValue(of(axiosError(404)));
      httpPost.mockReturnValue(of(axiosError(400)));

      const result = await service.runHealthCheck();

      expect(result.summary.down).toBe(API_MONITORING_ENTRIES.length);
      expect(result.summary.up).toBe(0);
      const sondeGet = result.apis.find((a) => a.httpStatus === 404);
      const sondePost = result.apis.find((a) => a.httpStatus === 400);
      expect(sondeGet?.error).toContain("HTTP 404");
      expect(sondePost?.error).toContain("HTTP 400");
    });

    it("signale un quota épuisé (429) comme 'down'", async () => {
      httpGet.mockReturnValue(of(axiosError(429)));
      httpPost.mockImplementation(reponseConforme);

      const result = await service.runHealthCheck();

      const enQuota = result.apis.filter((a) => a.httpStatus === 429);
      expect(enQuota.length).toBeGreaterThan(0);
      expect(enQuota.every((a) => a.status === "down")).toBe(true);
      expect(enQuota[0].error).toContain("Quota");
    });

    it("classe une réponse 200 sans la clé attendue comme 'down'", async () => {
      httpGet.mockReturnValue(of(axiosOk({ erreur: "format modifié" })));
      httpPost.mockReturnValue(of(axiosOk("<html>Maintenance</html>")));

      const result = await service.runHealthCheck();

      expect(result.summary.down).toBe(API_MONITORING_ENTRIES.length);
      const sondeCle = result.apis.find((a) => a.key === "georisques-catnat");
      const sondeTableau = result.apis.find((a) => a.key === "bdnb");
      expect(sondeCle?.httpStatus).toBe(200);
      expect(sondeCle?.error).toBe("Format de réponse inattendu : clé « data » absente");
      expect(sondeTableau?.error).toBe("Format de réponse inattendu : tableau attendu");
    });

    it("accepte une clé attendue dont la valeur est vide", async () => {
      httpGet.mockReturnValue(of(axiosOk({ data: [], features: [], results: [] })));
      httpPost.mockImplementation(reponseConforme);

      const result = await service.runHealthCheck();

      expect(result.apis.find((a) => a.key === "georisques-catnat")?.status).toBe("up");
    });

    it("classe un timeout / erreur réseau comme 'down'", async () => {
      httpGet.mockReturnValue(throwError(() => new Error("timeout of 5000ms exceeded")));
      httpPost.mockReturnValue(throwError(() => new Error("timeout of 5000ms exceeded")));

      const result = await service.runHealthCheck();

      expect(result.summary.down).toBe(API_MONITORING_ENTRIES.length);
      expect(result.apis[0].httpStatus).toBeNull();
      expect(result.apis[0].error).toContain("Délai d'attente");
    });

    it("appelle bien GET ou POST selon la méthode configurée", async () => {
      httpGet.mockImplementation(reponseConforme);
      httpPost.mockImplementation(reponseConforme);

      await service.runHealthCheck();

      const postEntries = API_MONITORING_ENTRIES.filter((e) => e.healthCheckMethod === "POST");
      const getEntries = API_MONITORING_ENTRIES.filter((e) => e.healthCheckMethod === "GET");
      expect(httpPost).toHaveBeenCalledTimes(postEntries.length);
      expect(httpGet).toHaveBeenCalledTimes(getEntries.length);
    });

    it("persiste un nouveau snapshot et déclenche un cleanup", async () => {
      httpGet.mockImplementation(reponseConforme);
      httpPost.mockImplementation(reponseConforme);

      await service.runHealthCheck();

      // db.execute appelé pour INSERT + DELETE des vieux snapshots
      const insertCalls = dbExecute.mock.calls.filter((call) => {
        const sqlText = JSON.stringify(call[0]);
        return sqlText.includes("INSERT INTO api_health_snapshots");
      });
      const deleteCalls = dbExecute.mock.calls.filter((call) => {
        const sqlText = JSON.stringify(call[0]);
        return sqlText.includes("DELETE FROM api_health_snapshots");
      });
      expect(insertCalls).toHaveLength(1);
      expect(deleteCalls).toHaveLength(1);
    });

    it("a un summary cohérent avec les apis (mix up + down)", async () => {
      let callCount = 0;
      httpGet.mockImplementation((url: string) => {
        callCount++;
        return callCount % 2 === 0 ? of(axiosError(503)) : reponseConforme(url);
      });
      httpPost.mockImplementation(reponseConforme);

      const result = await service.runHealthCheck();

      const totalFromSummary = result.summary.up + result.summary.slow + result.summary.down;
      expect(totalFromSummary).toBe(result.apis.length);
      expect(result.apis.length).toBe(API_MONITORING_ENTRIES.length);
    });

    it("joint au snapshot le taux d'échec réel des sources", async () => {
      const echecsReels = construireEchecsReels([
        { source: "GeoRisques-PPR", appels: 40, echecs: 38 },
      ]);
      echecsSources.mesurer.mockResolvedValueOnce(echecsReels);
      httpGet.mockImplementation(reponseConforme);
      httpPost.mockImplementation(reponseConforme);

      const result = await service.runHealthCheck();

      expect(result.echecsReels).toEqual(echecsReels);
    });

    it("inclut le checkedAt au format ISO", async () => {
      httpGet.mockImplementation(reponseConforme);
      httpPost.mockImplementation(reponseConforme);

      const result = await service.runHealthCheck();

      expect(result.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });
  });
});
