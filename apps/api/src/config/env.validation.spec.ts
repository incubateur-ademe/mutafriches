import { describe, it, expect } from "vitest";
import { validateEnvironment } from "./env.validation";

describe("validateEnvironment", () => {
  it("accepte un environnement vide (toutes les variables sont optionnelles)", () => {
    expect(() => validateEnvironment({})).not.toThrow();
  });

  it("accepte des valeurs valides", () => {
    const result = validateEnvironment({
      NODE_ENV: "production",
      PORT: "3000",
    });
    expect(result.PORT).toBe(3000);
    expect(result.NODE_ENV).toBe("production");
  });

  it("rejette un PORT non numérique", () => {
    expect(() => validateEnvironment({ PORT: "abc" })).toThrow(/PORT/);
  });

  it("accepte un PORT vide ou nul (conteneur one-off scalingo run)", () => {
    expect(validateEnvironment({ PORT: "" }).PORT).toBeUndefined();
    expect(validateEnvironment({ PORT: "0" }).PORT).toBeUndefined();
    expect(() => validateEnvironment({ PORT: "0" })).not.toThrow();
  });

  it("rejette un NODE_ENV inconnu", () => {
    expect(() => validateEnvironment({ NODE_ENV: "prod" })).toThrow(/NODE_ENV/);
  });

  it("accepte une durée de conservation de l'identifiant visiteur jusqu'au plafond CNIL", () => {
    expect(
      validateEnvironment({ DUREE_CONSERVATION_VISITEUR_MOIS: "25" })
        .DUREE_CONSERVATION_VISITEUR_MOIS,
    ).toBe(25);
    expect(
      validateEnvironment({ DUREE_CONSERVATION_VISITEUR_MOIS: "1" })
        .DUREE_CONSERVATION_VISITEUR_MOIS,
    ).toBe(1);
  });

  it("rejette une durée de conservation au-delà de 25 mois, nulle ou non numérique", () => {
    expect(() => validateEnvironment({ DUREE_CONSERVATION_VISITEUR_MOIS: "36" })).toThrow(
      /DUREE_CONSERVATION_VISITEUR_MOIS/,
    );
    expect(() => validateEnvironment({ DUREE_CONSERVATION_VISITEUR_MOIS: "0" })).toThrow(
      /DUREE_CONSERVATION_VISITEUR_MOIS/,
    );
    expect(() => validateEnvironment({ DUREE_CONSERVATION_VISITEUR_MOIS: "abc" })).toThrow(
      /DUREE_CONSERVATION_VISITEUR_MOIS/,
    );
  });
});
