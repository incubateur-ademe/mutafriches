import { afterEach, describe, expect, it, vi } from "vitest";
import { lireConfigMatomo } from "./matomo.config";

const VARIABLES_COMPLETES = {
  VITE_MATOMO_URL: "https://stats.beta.gouv.fr",
  VITE_MATOMO_SITE_ID: "42",
};

describe("lireConfigMatomo", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("est actif en production quand l'URL et le site sont renseignés", () => {
    expect(lireConfigMatomo(VARIABLES_COMPLETES, true)).toEqual({
      url: "https://stats.beta.gouv.fr/",
      siteId: "42",
      actif: true,
      debug: false,
    });
  });

  it("reste inactif hors production", () => {
    expect(lireConfigMatomo(VARIABLES_COMPLETES, false).actif).toBe(false);
  });

  it("reste inactif, sans avertissement, quand l'URL ou le site manque", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    expect(lireConfigMatomo({ VITE_MATOMO_SITE_ID: "42" }, true).actif).toBe(false);
    expect(lireConfigMatomo({ VITE_MATOMO_URL: "https://stats.beta.gouv.fr" }, true).actif).toBe(
      false,
    );
    expect(lireConfigMatomo({ VITE_MATOMO_URL: "  ", VITE_MATOMO_SITE_ID: "" }, true).actif).toBe(
      false,
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it("conserve une seule barre finale", () => {
    const config = lireConfigMatomo(
      { ...VARIABLES_COMPLETES, VITE_MATOMO_URL: "https://stats.beta.gouv.fr/" },
      true,
    );
    expect(config.url).toBe("https://stats.beta.gouv.fr/");
  });

  it("en debug, trace sans envoyer, même en production", () => {
    const config = lireConfigMatomo({ ...VARIABLES_COMPLETES, VITE_DEBUG_MATOMO: "true" }, true);
    expect(config).toMatchObject({ actif: false, debug: true });
  });

  it("active le debug sans URL ni site, pour vérifier les pages vues en local", () => {
    expect(lireConfigMatomo({ VITE_DEBUG_MATOMO: "true" }, false)).toMatchObject({
      actif: false,
      debug: true,
    });
  });

  it.each([
    ["une URL illisible", { ...VARIABLES_COMPLETES, VITE_MATOMO_URL: "stats.beta.gouv.fr" }],
    ["une URL en http", { ...VARIABLES_COMPLETES, VITE_MATOMO_URL: "http://stats.beta.gouv.fr" }],
    ["un site non numérique", { ...VARIABLES_COMPLETES, VITE_MATOMO_SITE_ID: "mutafriches" }],
  ])("se désactive et avertit sans lever sur %s", (_cas, variables) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    expect(() => lireConfigMatomo(variables, true)).not.toThrow();
    expect(lireConfigMatomo(variables, true).actif).toBe(false);
    expect(warn).toHaveBeenCalled();
  });
});
