import { describe, expect, it } from "vitest";
import { commandesInitialisation, commandesPageVue, construireUrlSuivie } from "./matomo.utils";

const ORIGINE = "https://mutafriches.beta.gouv.fr";

describe("construireUrlSuivie", () => {
  it("garde le chemin sans point d'interrogation quand aucun paramètre n'est suivi", () => {
    expect(construireUrlSuivie(ORIGINE, "/analyser", "")).toBe(`${ORIGINE}/analyser`);
    expect(construireUrlSuivie(ORIGINE, "/resultats", "?source=newsletter&ref=x")).toBe(
      `${ORIGINE}/resultats`,
    );
  });

  it("garde les paramètres de navigation et de campagne Matomo", () => {
    expect(construireUrlSuivie(ORIGINE, "/comprendre-les-analyses", "?onglet=sources")).toBe(
      `${ORIGINE}/comprendre-les-analyses?onglet=sources`,
    );
    expect(
      construireUrlSuivie(ORIGINE, "/statistiques", "?vue=public&mtm_campaign=salon&pk_kwd=friche"),
    ).toBe(`${ORIGINE}/statistiques?vue=public&mtm_campaign=salon&pk_kwd=friche`);
  });

  it("n'envoie jamais l'URL de retour ni l'intégrateur", () => {
    const url = construireUrlSuivie(
      ORIGINE,
      "/",
      "?integrator=benefriches&callbackUrl=https%3A%2F%2Fexemple.fr%2Fretour%3Fjeton%3Dabc&callbackLabel=Retour",
    );
    expect(url).toBe(`${ORIGINE}/`);
  });
});

describe("commandes Matomo", () => {
  it("désactive les cookies et déclare le site avant tout", () => {
    expect(commandesInitialisation("https://stats.beta.gouv.fr/", "42")).toEqual([
      ["disableCookies"],
      ["setTrackerUrl", "https://stats.beta.gouv.fr/matomo.php"],
      ["setSiteId", "42"],
      ["enableLinkTracking"],
    ]);
  });

  it("pose l'URL suivie avant de compter la page vue", () => {
    expect(commandesPageVue(`${ORIGINE}/analyser`)).toEqual([
      ["setCustomUrl", `${ORIGINE}/analyser`],
      ["trackPageView"],
    ]);
  });
});
