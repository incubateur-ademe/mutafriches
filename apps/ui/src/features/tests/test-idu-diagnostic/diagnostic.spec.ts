import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { parseIdu, diagnostiquerIdu } from "./diagnostic";
import {
  fetchParcelByRef,
  fetchSectionParcels,
} from "@shared/services/cadastre/api.cadastre.service";

vi.mock("@shared/services/cadastre/api.cadastre.service", () => ({
  fetchParcelByRef: vi.fn(),
  fetchSectionParcels: vi.fn(),
}));

const mockedByRef = vi.mocked(fetchParcelByRef);
const mockedSection = vi.mocked(fetchSectionParcels);

// geo.api.gouv.fr : commune toujours résolue dans les tests
function stubGeoApi(nom: string | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: nom !== null,
      json: async () => (nom ? { nom } : {}),
    }),
  );
}

function fc(numeros: string[], contenance?: number) {
  return {
    type: "FeatureCollection" as const,
    features: numeros.map((numero) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [0, 0] },
      properties: { numero, contenance },
    })),
  };
}

describe("parseIdu", () => {
  it("découpe un IDU métropole", () => {
    expect(parseIdu("920360000L0266")).toEqual({
      departement: "92",
      codeInsee: "92036",
      prefixe: "000",
      section: "0L",
      numero: "0266",
    });
  });

  it("gère un préfixe de commune absorbée", () => {
    expect(parseIdu("49345133AB0171")).toEqual({
      departement: "49",
      codeInsee: "49345",
      prefixe: "133",
      section: "AB",
      numero: "0171",
    });
  });

  it("gère la Corse (2A/2B)", () => {
    expect(parseIdu("2A004000AB0001").codeInsee).toBe("2A004");
  });

  // IDU réels relevés au cadastre IGN (apicarto), un par territoire d'outre-mer couvert.
  it.each([
    ["Guadeloupe", "97105000AT0143", "971", "97105", "AT", "0143"],
    ["Martinique", "97209000BH0011", "972", "97209", "BH", "0011"],
    ["Martinique, section à 1 lettre", "972090000A0003", "972", "97209", "0A", "0003"],
    ["Guyane", "97302000AL0013", "973", "97302", "AL", "0013"],
    ["La Réunion", "97416000EL0140", "974", "97416", "EL", "0140"],
    ["Mayotte", "97611000AO0161", "976", "97611", "AO", "0161"],
    ["Saint-Barthélemy", "97701000AE0202", "977", "97701", "AE", "0202"],
    ["Saint-Martin", "97801000BP0001", "978", "97801", "BP", "0001"],
  ])("découpe un IDU d'outre-mer (%s)", (_cas, idu, departement, codeInsee, section, numero) => {
    expect(parseIdu(idu)).toEqual({ departement, codeInsee, prefixe: "000", section, numero });
  });
});

describe("diagnostiquerIdu", () => {
  beforeEach(() => {
    mockedByRef.mockReset();
    mockedSection.mockReset();
    stubGeoApi("Gennevilliers");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejette un format invalide sans appeler le cadastre", async () => {
    const r = await diagnostiquerIdu("PAS-UN-IDU");
    expect(r.statut).toBe("format-invalide");
    expect(mockedByRef).not.toHaveBeenCalled();
  });

  it("retourne 'trouvee' quand la parcelle existe", async () => {
    mockedByRef.mockResolvedValue(fc(["0266"], 1234));
    const r = await diagnostiquerIdu("920360000L0265");
    expect(r.statut).toBe("trouvee");
    expect(r.contenance).toBe(1234);
  });

  it("détecte un numéro périmé et liste les voisins", async () => {
    mockedByRef.mockResolvedValue(fc([])); // exact introuvable
    mockedSection.mockResolvedValue(fc(["0263", "0264", "0265", "0267", "0268"]));
    const r = await diagnostiquerIdu("920360000L0266");
    expect(r.statut).toBe("numero-introuvable");
    expect(r.voisins).toContain("0265");
    expect(r.voisins).toContain("0267");
  });

  it("détecte une section absente", async () => {
    mockedByRef.mockResolvedValue(fc([]));
    mockedSection.mockResolvedValue(fc([]));
    const r = await diagnostiquerIdu("920360000L0266");
    expect(r.statut).toBe("section-absente");
  });

  const urlGeocodeur = (): URL => {
    const appels = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    return new URL(appels.find((url) => url.includes("/geocodage/search")) as string);
  };

  // Le géocodeur IGN attend le découpage du cadastre : il refuse « 974 » + « 16 » (400).
  it.each([
    ["métropole", "920360000L0266", "92", "036"],
    ["Corse", "2A004000AB0001", "2A", "004"],
    ["Guadeloupe", "97105000AT0143", "97", "105"],
    ["Martinique", "97209000BH0011", "97", "209"],
    ["Guyane", "97302000AL0013", "97", "302"],
    ["La Réunion", "97416000EL0140", "97", "416"],
    ["Mayotte", "97611000AO0161", "97", "611"],
    ["Saint-Barthélemy", "97701000AE0202", "97", "701"],
    ["Saint-Martin", "97801000BP0001", "97", "801"],
  ])(
    "interroge le géocodeur avec un département sur 2 caractères (%s)",
    async (_cas, idu, departement, commune) => {
      mockedByRef.mockResolvedValue(fc(["0001"], 100));

      await diagnostiquerIdu(idu);

      const params = urlGeocodeur().searchParams;
      expect(params.get("departmentcode")).toBe(departement);
      expect(params.get("municipalitycode")).toBe(commune);
    },
  );

  it.each([
    ["Guadeloupe", "97105000AT0143", "97105", "AT", "0143"],
    ["Martinique, section à 1 lettre", "97209000A0003", "97209", "0A", "0003"],
    ["Guyane", "97302000AL0013", "97302", "AL", "0013"],
    ["La Réunion", "97416000EL0140", "97416", "EL", "0140"],
    ["Mayotte", "97611000AO0161", "97611", "AO", "0161"],
    ["Saint-Barthélemy", "97701000AE0202", "97701", "AE", "0202"],
    ["Saint-Martin", "97801000BP0001", "97801", "BP", "0001"],
  ])(
    "interroge le cadastre avec le code INSEE sur 5 caractères (%s)",
    async (_cas, idu, codeInsee, section, numero) => {
      mockedByRef.mockResolvedValue(fc([numero], 100));

      const r = await diagnostiquerIdu(idu);

      expect(r.statut).toBe("trouvee");
      expect(mockedByRef).toHaveBeenCalledWith(codeInsee, section, numero);
    },
  );

  it("signale une erreur API", async () => {
    mockedByRef.mockResolvedValue(null);
    const r = await diagnostiquerIdu("920360000L0266");
    expect(r.statut).toBe("erreur");
  });
});
