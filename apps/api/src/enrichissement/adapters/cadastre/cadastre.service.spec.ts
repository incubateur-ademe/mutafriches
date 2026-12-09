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
    ["La Réunion, section à 2 lettres", "97416000EL0140", "97416", "EL", "0140"],
    ["Martinique, section à 1 lettre", "972090000O0498", "97209", "0O", "0498"],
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
