import { describe, it, expect, beforeEach, vi } from "vitest";
import { of, throwError } from "rxjs";
import { HttpService } from "@nestjs/axios";
import { CadastreService } from "./cadastre.service";

interface ParamsIgn {
  code_insee: string;
  section: string;
  numero: string;
}

const parcelle = (idu: string, codeInsee: string, commune: string) => ({
  type: "Feature",
  geometry: {
    type: "MultiPolygon",
    coordinates: [
      [
        [
          [55.4844, -21.3448],
          [55.4842, -21.3448],
          [55.4843, -21.3446],
          [55.4844, -21.3448],
        ],
      ],
    ],
  },
  properties: { idu, code_insee: codeInsee, nom_com: commune, contenance: 426 },
});

const localisant = (idu: string) => ({
  type: "Feature",
  geometry: { type: "MultiPoint", coordinates: [[55.4843, -21.3447]] },
  properties: { idu },
});

describe("CadastreService", () => {
  let service: CadastreService;
  let httpGet: ReturnType<typeof vi.fn>;

  const repondre = (idu: string, codeInsee: string, commune: string): void => {
    httpGet.mockImplementation((url: string) =>
      of({
        data: {
          features: [
            url.endsWith("/localisant") ? localisant(idu) : parcelle(idu, codeInsee, commune),
          ],
        },
      }),
    );
  };

  const paramsEnvoyes = (): ParamsIgn[] =>
    httpGet.mock.calls.map(([, config]) => (config as { params: ParamsIgn }).params);

  beforeEach(() => {
    httpGet = vi.fn();
    service = new CadastreService({ get: httpGet } as unknown as HttpService);
  });

  it.each([
    ["métropole, section à 2 lettres", "49353000AV0201", "49353", "AV", "0201"],
    ["métropole, section à 1 lettre", "07019000B2188", "07019", "0B", "2188"],
    ["métropole, section préfixée d'un zéro", "070190000B2188", "07019", "0B", "2188"],
    ["Corse", "2A004000AC0045", "2A004", "AC", "0045"],
    // Outre-mer : IDU réels relevés au cadastre IGN (apicarto), un par territoire couvert
    ["Guadeloupe", "97105000AT0143", "97105", "AT", "0143"],
    ["Martinique, section à 2 lettres", "97209000BH0011", "97209", "BH", "0011"],
    ["Martinique, section à 1 lettre préfixée", "972090000O0498", "97209", "0O", "0498"],
    ["Martinique, section à 1 lettre", "97209000A0003", "97209", "0A", "0003"],
    ["Guyane, Cayenne", "97302000AL0013", "97302", "AL", "0013"],
    ["Guyane, Saint-Laurent-du-Maroni", "97311000AM0001", "97311", "AM", "0001"],
    ["La Réunion, Saint-Denis", "97411000AK0001", "97411", "AK", "0001"],
    ["La Réunion, Saint-Pierre", "97416000EL0140", "97416", "EL", "0140"],
    ["Mayotte, Mamoudzou", "97611000AO0161", "97611", "AO", "0161"],
    ["Mayotte, Dzaoudzi", "97608000AK0117", "97608", "AK", "0117"],
    ["Saint-Barthélemy", "97701000AE0202", "97701", "AE", "0202"],
    ["Saint-Martin", "97801000BP0001", "97801", "BP", "0001"],
    ["Paris, arrondissement ramené à la commune", "75113000DL0052", "75056", "DL", "0052"],
  ])(
    "interroge l'IGN avec un code INSEE de 5 caractères (%s)",
    async (_cas, idu, insee, section, numero) => {
      repondre(idu, insee, "Commune");

      const resultat = await service.getParcelleInfo(idu);

      expect(resultat.success).toBe(true);
      expect(httpGet).toHaveBeenCalledTimes(2);
      for (const params of paramsEnvoyes()) {
        expect(params.code_insee).toBe(insee);
        expect(params.section).toBe(section);
        expect(params.numero).toBe(numero);
      }
    },
  );

  it("renvoie la parcelle d'outre-mer avec son code INSEE et ses coordonnées", async () => {
    repondre("97416000EL0140", "97416", "Saint-Pierre");

    const resultat = await service.getParcelleInfo("97416000EL0140");

    expect(resultat.data).toMatchObject({
      identifiant: "97416000EL0140",
      codeInsee: "97416",
      commune: "Saint-Pierre",
      surface: 426,
      coordonnees: { latitude: -21.3447, longitude: 55.4843 },
    });
  });

  it.each([
    ["Guadeloupe", "97105000AT0143", "97105"],
    ["Martinique", "97209000BH0011", "97209"],
    ["Guyane", "97302000AL0013", "97302"],
    ["La Réunion", "97416000EL0140", "97416"],
    ["Mayotte", "97611000AO0161", "97611"],
    ["Saint-Barthélemy", "97701000AE0202", "97701"],
    ["Saint-Martin", "97801000BP0001", "97801"],
  ])("renvoie l'identifiant et le code INSEE inchangés (%s)", async (_cas, idu, insee) => {
    repondre(idu, insee, "Commune");

    const resultat = await service.getParcelleInfo(idu);

    expect(resultat.data).toMatchObject({ identifiant: idu, codeInsee: insee });
  });

  it("refuse l'ancien identifiant d'outre-mer à 15 caractères sans appeler l'IGN", async () => {
    const resultat = await service.getParcelleInfo("974160000EL0140");

    expect(resultat.success).toBe(false);
    expect(httpGet).not.toHaveBeenCalled();
  });

  // Saint-Pierre-et-Miquelon : l'IGN répond 200 avec une collection vide.
  it("renvoie un échec quand le territoire n'a aucune parcelle au cadastre IGN", async () => {
    httpGet.mockReturnValue(of({ data: { features: [] } }));

    const resultat = await service.getParcelleInfo("97502000AB0001");

    expect(resultat.success).toBe(false);
    expect(paramsEnvoyes()[0].code_insee).toBe("97502");
  });

  // Polynésie française, Nouvelle-Calédonie, Wallis-et-Futuna : « Invalid INSEE code » (400).
  it.each([
    ["Wallis-et-Futuna", "98613000AB0001", "98613"],
    ["Polynésie française", "98735000AB0001", "98735"],
    ["Nouvelle-Calédonie", "98818000AB0001", "98818"],
  ])(
    "renvoie un échec sans exception quand l'IGN refuse le code (%s)",
    async (_cas, idu, insee) => {
      httpGet.mockReturnValue(throwError(() => new Error("Request failed with status code 400")));

      const resultat = await service.getParcelleInfo(idu);

      expect(resultat.success).toBe(false);
      expect(paramsEnvoyes()[0].code_insee).toBe(insee);
    },
  );

  it("refuse un identifiant invalide sans appeler l'IGN", async () => {
    const resultat = await service.getParcelleInfo("INVALIDE");

    expect(resultat.success).toBe(false);
    expect(httpGet).not.toHaveBeenCalled();
  });

  it("renvoie un échec sans lever d'exception quand l'IGN refuse la requête", async () => {
    httpGet.mockReturnValue(throwError(() => new Error("Request failed with status code 400")));

    const resultat = await service.getParcelleInfo("97416000EL0140");

    expect(resultat.success).toBe(false);
    expect(resultat.error).toContain("400");
  });
});
