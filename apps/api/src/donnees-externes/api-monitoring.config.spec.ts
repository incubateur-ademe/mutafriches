import { describe, it, expect } from "vitest";
import { API_MONITORING_ENTRIES } from "./api-monitoring.config";
import { ROUTES_API_CARTO_NATURE } from "../enrichissement/adapters/api-carto/nature/api-carto-nature.constants";

describe("API_MONITORING_ENTRIES", () => {
  it("a des clés uniques", () => {
    const cles = API_MONITORING_ENTRIES.map((entry) => entry.key);

    expect(new Set(cles).size).toBe(cles.length);
  });

  // Le retrait d'une seule route fausse le zonage environnemental sans toucher les autres
  it.each(Object.values(ROUTES_API_CARTO_NATURE))(
    "sonde la route API Carto Nature %s interrogée par l'adapter",
    (route) => {
      const sondes = API_MONITORING_ENTRIES.filter(
        (entry) => entry.healthCheckUrl === `https://apicarto.ign.fr/api${route}`,
      );

      expect(sondes).toHaveLength(1);
      expect(sondes[0].healthCheckMethod).toBe("POST");
      expect(sondes[0].healthCheckPayload).toEqual({
        geom: { type: "Point", coordinates: [2.3522, 48.8566] },
      });
    },
  );
});
