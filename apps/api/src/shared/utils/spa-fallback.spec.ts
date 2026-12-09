import { describe, it, expect } from "vitest";
import { doitServirIndexSpa } from "./spa-fallback";

describe("doitServirIndexSpa", () => {
  it.each(["/", "/analyser", "/qualification/site", "/resultats", "/partenaires/cci-92"])(
    "sert index.html pour la page %s",
    (chemin) => {
      expect(doitServirIndexSpa("GET", chemin)).toBe(true);
    },
  );

  it("sert index.html au rechargement de la page /enrichissement", () => {
    expect(doitServirIndexSpa("GET", "/enrichissement")).toBe(true);
    expect(doitServirIndexSpa("GET", "/enrichissement/")).toBe(true);
  });

  it("laisse l'appel d'enrichissement à l'API", () => {
    expect(doitServirIndexSpa("POST", "/enrichissement")).toBe(false);
  });

  it.each([
    ["GET", "/api/stats"],
    ["GET", "/api"],
    ["GET", "/evaluation/metadata"],
    ["POST", "/evaluation/calculer"],
    ["POST", "/evenements"],
    ["GET", "/health"],
    ["GET", "/enrichissement/inconnu"],
  ])("laisse %s %s à l'API", (methode, chemin) => {
    expect(doitServirIndexSpa(methode, chemin)).toBe(false);
  });

  it("laisse les fichiers statiques au serveur de fichiers", () => {
    expect(doitServirIndexSpa("GET", "/assets/index-B05oM-jv.js")).toBe(false);
    expect(doitServirIndexSpa("GET", "/favicon.ico")).toBe(false);
  });
});
