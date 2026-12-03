import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ecrireRayonIcpeTest,
  estRayonIcpeDEssai,
  lireRayonIcpeTest,
} from "./rayon-icpe-test.store";

describe("rayon ICPE d'essai", () => {
  // Environnement de test sans navigateur : sessionStorage simulé
  let stockage: Map<string, string>;

  beforeEach(() => {
    stockage = new Map<string, string>();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (cle: string): string | null => stockage.get(cle) ?? null,
        setItem: (cle: string, valeur: string): void => void stockage.set(cle, valeur),
        removeItem: (cle: string): void => void stockage.delete(cle),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("vaut la règle en vigueur tant que rien n'est choisi", () => {
    expect(lireRayonIcpeTest()).toBe(500);
  });

  it.each([100, 1000] as const)("garde le choix de %i m le temps de l'onglet", (rayon) => {
    ecrireRayonIcpeTest(rayon);

    expect(lireRayonIcpeTest()).toBe(rayon);
  });

  it("oublie l'essai quand on revient à la règle en vigueur", () => {
    ecrireRayonIcpeTest(100);
    ecrireRayonIcpeTest(500);

    expect(lireRayonIcpeTest()).toBe(500);
    expect(stockage.size).toBe(0);
  });

  it("écarte une valeur stockée hors liste", () => {
    stockage.set("mutafriches:rayon-icpe-test", "250");

    expect(lireRayonIcpeTest()).toBe(500);
  });

  it("ignore le choix stocké quand les panneaux de test sont désactivés", () => {
    ecrireRayonIcpeTest(100);
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_SHOW_DEBUG_PANEL", "");

    expect(lireRayonIcpeTest()).toBe(500);
  });

  it("retombe sur la règle en vigueur sans stockage disponible", () => {
    vi.stubGlobal("window", {
      get sessionStorage(): never {
        throw new Error("accès refusé");
      },
    });

    expect(() => ecrireRayonIcpeTest(100)).not.toThrow();
    expect(lireRayonIcpeTest()).toBe(500);
  });

  it("ne reconnaît comme essai qu'un rayon de la liste, hors règle en vigueur", () => {
    expect(estRayonIcpeDEssai(100)).toBe(true);
    expect(estRayonIcpeDEssai(1000)).toBe(true);
    expect(estRayonIcpeDEssai(500)).toBe(false);
    expect(estRayonIcpeDEssai(250)).toBe(false);
    expect(estRayonIcpeDEssai(undefined)).toBe(false);
  });
});
