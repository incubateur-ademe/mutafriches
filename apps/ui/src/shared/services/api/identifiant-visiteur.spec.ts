import { describe, it, expect } from "vitest";
import { STORAGE_KEYS } from "../../config/storage-keys.config";
import {
  DATE_PREMIERS_IDENTIFIANTS_VISITEURS,
  lireOuCreerIdentifiantVisiteur,
  type StockageCleValeur,
} from "./identifiant-visiteur";

function stockage(initial: Record<string, string> = {}): StockageCleValeur & {
  valeurs: Record<string, string>;
} {
  const valeurs = { ...initial };
  return {
    valeurs,
    getItem: (cle) => valeurs[cle] ?? null,
    setItem: (cle, valeur) => {
      valeurs[cle] = valeur;
    },
  };
}

const genererNouveau = (): string => "nouvel-identifiant";

describe("lireOuCreerIdentifiantVisiteur", () => {
  const maintenant = new Date("2026-12-04T10:00:00.000Z");

  it("crée un identifiant daté au premier passage", () => {
    const s = stockage();

    expect(lireOuCreerIdentifiantVisiteur(s, maintenant, genererNouveau)).toBe(
      "nouvel-identifiant",
    );
    expect(s.valeurs[STORAGE_KEYS.VISITOR_ID_CREE_LE]).toBe(maintenant.toISOString());
  });

  it("garde l'identifiant pendant 13 mois sans repousser sa date", () => {
    const s = stockage({
      [STORAGE_KEYS.VISITOR_ID]: "existant",
      [STORAGE_KEYS.VISITOR_ID_CREE_LE]: "2025-11-05T10:00:00.000Z",
    });

    expect(lireOuCreerIdentifiantVisiteur(s, maintenant, genererNouveau)).toBe("existant");
    expect(s.valeurs[STORAGE_KEYS.VISITOR_ID_CREE_LE]).toBe("2025-11-05T10:00:00.000Z");
  });

  it("renouvelle l'identifiant au bout de 13 mois", () => {
    const s = stockage({
      [STORAGE_KEYS.VISITOR_ID]: "existant",
      [STORAGE_KEYS.VISITOR_ID_CREE_LE]: "2025-11-04T10:00:00.000Z",
    });

    expect(lireOuCreerIdentifiantVisiteur(s, maintenant, genererNouveau)).toBe(
      "nouvel-identifiant",
    );
    expect(s.valeurs[STORAGE_KEYS.VISITOR_ID_CREE_LE]).toBe(maintenant.toISOString());
  });

  it("date un identifiant sans date de la mise en production de l'ADR-0018", () => {
    const s = stockage({ [STORAGE_KEYS.VISITOR_ID]: "ancien" });

    expect(lireOuCreerIdentifiantVisiteur(s, maintenant, genererNouveau)).toBe("ancien");
    expect(s.valeurs[STORAGE_KEYS.VISITOR_ID_CREE_LE]).toBe(DATE_PREMIERS_IDENTIFIANTS_VISITEURS);

    const apresTreizeMois = new Date("2027-07-24T00:00:00.000Z");
    expect(lireOuCreerIdentifiantVisiteur(s, apresTreizeMois, genererNouveau)).toBe(
      "nouvel-identifiant",
    );
  });

  it("traite une date illisible comme celle de la mise en production de l'ADR-0018", () => {
    const s = stockage({
      [STORAGE_KEYS.VISITOR_ID]: "existant",
      [STORAGE_KEYS.VISITOR_ID_CREE_LE]: "pas-une-date",
    });

    expect(lireOuCreerIdentifiantVisiteur(s, maintenant, genererNouveau)).toBe("existant");
    expect(s.valeurs[STORAGE_KEYS.VISITOR_ID_CREE_LE]).toBe(DATE_PREMIERS_IDENTIFIANTS_VISITEURS);
  });

  it("renouvelle un identifiant daté dans le futur", () => {
    const s = stockage({
      [STORAGE_KEYS.VISITOR_ID]: "existant",
      [STORAGE_KEYS.VISITOR_ID_CREE_LE]: "2030-01-01T00:00:00.000Z",
    });

    expect(lireOuCreerIdentifiantVisiteur(s, maintenant, genererNouveau)).toBe(
      "nouvel-identifiant",
    );
  });
});
