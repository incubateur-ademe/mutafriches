import { describe, it, expect, beforeEach, vi } from "vitest";
import { of, throwError } from "rxjs";
import { HttpService } from "@nestjs/axios";
import { ApiCartoNatureService } from "./api-carto-nature.service";
import { ROUTES_API_CARTO_NATURE } from "./api-carto-nature.constants";
import { ParcelleGeometry } from "../../../services/shared/geometry.types";

const geometrie: ParcelleGeometry = { type: "Point", coordinates: [4.55, 43.5] };

const collection = (nombre: number): Record<string, unknown> => ({
  type: "FeatureCollection",
  features: Array.from({ length: nombre }, (_, i) => ({
    type: "Feature",
    id: `sic.${i}`,
    geometry: { type: "MultiPolygon", coordinates: [] },
    properties: { sitename: "Camargue" },
  })),
  totalFeatures: nombre,
});

describe("ApiCartoNatureService", () => {
  let service: ApiCartoNatureService;
  let httpPost: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    httpPost = vi.fn();
    service = new ApiCartoNatureService({ post: httpPost } as unknown as HttpService);
  });

  // Routes relevées dans la spec du module Nature (https://apicarto.ign.fr/api/doc/nature.yml).
  // Les anciens chemins (natura2000-directive-habitats, reserves-naturelles…) répondent 404.
  it.each([
    ["queryNatura2000Habitats", "/nature/natura-habitat"],
    ["queryNatura2000Oiseaux", "/nature/natura-oiseaux"],
    ["queryZnieff1", "/nature/znieff1"],
    ["queryZnieff2", "/nature/znieff2"],
    ["queryParcNaturelRegional", "/nature/pnr"],
    ["queryReservesNaturelles", "/nature/rnn"],
    ["queryReservesNaturellesCorse", "/nature/rnc"],
  ] as const)("%s interroge %s avec la géométrie", async (methode, route) => {
    httpPost.mockReturnValue(of({ data: collection(0) }));

    await service[methode](geometrie);

    expect(httpPost).toHaveBeenCalledExactlyOnceWith(
      `https://apicarto.ign.fr/api${route}`,
      { geom: geometrie },
      expect.objectContaining({ timeout: 10000 }),
    );
  });

  it("expose une méthode par route déclarée", () => {
    expect(Object.values(ROUTES_API_CARTO_NATURE)).toHaveLength(7);
  });

  it("rend les zones trouvées", async () => {
    httpPost.mockReturnValue(of({ data: collection(2) }));

    const res = await service.queryNatura2000Habitats(geometrie);

    expect(res.success).toBe(true);
    expect(res.data?.features).toHaveLength(2);
    expect(res.responseTimeMs).toBeGreaterThanOrEqual(0);
  });

  it("lit une collection vide comme une absence de zone, pas comme un échec", async () => {
    httpPost.mockReturnValue(of({ data: collection(0) }));

    const res = await service.queryReservesNaturelles(geometrie);

    expect(res.success).toBe(true);
    expect(res.data?.features).toEqual([]);
  });

  it("rend un échec sur une route introuvable (404), sans exception", async () => {
    httpPost.mockReturnValue(
      throwError(() =>
        Object.assign(new Error("Request failed with status code 404"), {
          isAxiosError: true,
          response: { status: 404, data: "Cannot POST /api/nature/reserves-naturelles" },
        }),
      ),
    );

    const res = await service.queryReservesNaturelles(geometrie);

    expect(res.success).toBe(false);
    expect(res.data).toBeUndefined();
    expect(res.error).toContain("404");
  });

  it("rend un échec sur une erreur réseau", async () => {
    httpPost.mockReturnValue(throwError(() => new Error("timeout of 10000ms exceeded")));

    const res = await service.queryZnieff1(geometrie);

    expect(res.success).toBe(false);
    expect(res.error).toContain("timeout");
  });

  it.each([
    ["une page HTML", "<!DOCTYPE html><html></html>"],
    ["un corps vide", undefined],
    ["un objet sans features", { type: "FeatureCollection" }],
  ])("rend un échec si la réponse 200 est %s", async (_cas, data) => {
    httpPost.mockReturnValue(of({ data }));

    const res = await service.queryNatura2000Oiseaux(geometrie);

    expect(res.success).toBe(false);
  });
});
