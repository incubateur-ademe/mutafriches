import { describe, expect, it } from "vitest";
import { lireCampagne } from "./campagne.utils";

describe("lireCampagne", () => {
  it("lit le paramètre ref", () => {
    expect(lireCampagne(new URLSearchParams("?ref=Connect"))).toBe("Connect");
  });

  it("retombe sur mtm_campaign quand ref est absent", () => {
    expect(lireCampagne(new URLSearchParams("?mtm_campaign=conf-qgis-lille"))).toBe(
      "conf-qgis-lille",
    );
  });

  it("garde ref quand les deux paramètres sont présents", () => {
    expect(lireCampagne(new URLSearchParams("?mtm_campaign=matomo&ref=historique"))).toBe(
      "historique",
    );
  });

  it("retombe sur mtm_campaign quand ref est vide", () => {
    expect(lireCampagne(new URLSearchParams("?ref=&mtm_campaign=conf-qgis-lille"))).toBe(
      "conf-qgis-lille",
    );
  });

  it("ne lit pas les autres paramètres de campagne", () => {
    expect(lireCampagne(new URLSearchParams("?source=qgis&mtm_source=newsletter"))).toBeNull();
  });

  it("retourne null sans paramètre de campagne", () => {
    expect(lireCampagne(new URLSearchParams(""))).toBeNull();
  });

  it("tronque à la longueur acceptée par le DTO d'événement", () => {
    const campagne = lireCampagne(new URLSearchParams(`?mtm_campaign=${"a".repeat(150)}`));

    expect(campagne).toHaveLength(100);
  });
});
