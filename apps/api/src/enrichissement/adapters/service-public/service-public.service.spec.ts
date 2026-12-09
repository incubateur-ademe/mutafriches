import { describe, it, expect, beforeEach, vi } from "vitest";
import { of, throwError } from "rxjs";
import { HttpService } from "@nestjs/axios";
import { ServicePublicService } from "./service-public.service";
import { SERVICE_PUBLIC_TIMEOUT_MS } from "./service-public.constants";

type Fiche = Record<string, string | null>;

// Format réel de l'annuaire : pivot et adresse sont des chaînes JSON, pas des objets.
const fiche = (
  nom: string,
  type: string,
  options: { rang?: string; latitude?: string; longitude?: string; sansAdresse?: boolean } = {},
): Fiche => ({
  nom,
  pivot: JSON.stringify([{ type_service_local: type, code_insee_commune: ["13004"] }]),
  adresse: options.sansAdresse
    ? null
    : JSON.stringify([
        {
          type_adresse: "Adresse",
          numero_voie: "Place de la République",
          complement1: "",
          complement2: "",
          code_postal: "13200",
          nom_commune: "Arles",
          latitude: options.latitude ?? "43.6766",
          longitude: options.longitude ?? "4.6278",
        },
      ]),
  ancien_code_pivot: options.rang ?? null,
});

describe("ServicePublicService", () => {
  let service: ServicePublicService;
  let httpGet: ReturnType<typeof vi.fn>;

  const repondre = (results: Fiche[]): void => {
    httpGet.mockReturnValue(of({ data: { total_count: results.length, results } }));
  };

  beforeEach(() => {
    httpGet = vi.fn();
    service = new ServicePublicService({ get: httpGet } as unknown as HttpService);
  });

  it("filtre côté serveur sur la commune et le type mairie, avec timeout", async () => {
    repondre([fiche("Mairie - Arles", "mairie")]);

    await service.getMairieCoordonnees("13004");

    const [, config] = httpGet.mock.calls[0] as [
      string,
      { params: Record<string, string>; timeout: number },
    ];
    expect(config.params.where).toBe('code_insee_commune="13004" and search(pivot, "mairie")');
    expect(config.timeout).toBe(SERVICE_PUBLIC_TIMEOUT_MS);
  });

  it("renvoie les coordonnées et l'adresse de la mairie", async () => {
    repondre([fiche("Mairie - Arles", "mairie")]);

    const res = await service.getMairieCoordonnees("13004");

    expect(res.success).toBe(true);
    expect(res.source).toBe("API Service Public");
    expect(res.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(res.data).toEqual({
      codeInsee: "13004",
      nomCommune: "Mairie - Arles",
      coordonnees: { latitude: 43.6766, longitude: 4.6278 },
      adresse: "Mairie - Arles, Place de la République, 13200, Arles",
    });
  });

  it("écarte une fiche nommée « mairie » qui n'est pas de type mairie", async () => {
    repondre([
      fiche("Point-justice de la mairie d'Arles", "point_justice", { latitude: "43.1" }),
      fiche("Mairie - Arles", "mairie"),
    ]);

    const res = await service.getMairieCoordonnees("13004");

    expect(res.data?.nomCommune).toBe("Mairie - Arles");
  });

  it("retient la mairie principale d'une commune qui en compte plusieurs", async () => {
    repondre([
      fiche("Mairie annexe - Cheux", "mairie", { rang: "mairie-14098-03", latitude: "49.1" }),
      fiche("Mairie - Thue et Mue", "mairie", { rang: "mairie-14098-01", latitude: "49.2" }),
      fiche("Mairie annexe - Brouay", "mairie", { rang: "mairie-14098-02", latitude: "49.3" }),
    ]);

    const res = await service.getMairieCoordonnees("14098");

    expect(res.data?.nomCommune).toBe("Mairie - Thue et Mue");
    expect(res.data?.coordonnees.latitude).toBe(49.2);
  });

  it("se rabat sur la mairie suivante si la principale n'a pas de coordonnées", async () => {
    repondre([
      fiche("Mairie - Thue et Mue", "mairie", { rang: "mairie-14098-01", sansAdresse: true }),
      fiche("Mairie annexe - Brouay", "mairie", { rang: "mairie-14098-02", latitude: "49.3" }),
    ]);

    const res = await service.getMairieCoordonnees("14098");

    expect(res.data?.nomCommune).toBe("Mairie annexe - Brouay");
  });

  it("échoue sans lever d'erreur quand la commune n'a aucune fiche mairie", async () => {
    repondre([]);

    const res = await service.getMairieCoordonnees("75101");

    expect(res.success).toBe(false);
    expect(res.error).toBe("Mairie non trouvée pour le code INSEE 75101");
    expect(res.responseTimeMs).toBeGreaterThanOrEqual(0);
  });

  it("échoue quand aucune mairie n'a de coordonnées exploitables", async () => {
    repondre([fiche("Mairie - Arles", "mairie", { latitude: "", longitude: "" })]);

    const res = await service.getMairieCoordonnees("13004");

    expect(res.success).toBe(false);
    expect(res.error).toBe("Coordonnées GPS non disponibles pour 13004");
  });

  it("ignore une fiche dont le pivot est illisible", async () => {
    repondre([{ ...fiche("Mairie - Arles", "mairie"), pivot: "{non-json" }]);

    const res = await service.getMairieCoordonnees("13004");

    expect(res.success).toBe(false);
  });

  it("ne lève pas d'erreur quand l'API échoue", async () => {
    httpGet.mockReturnValue(throwError(() => new Error("timeout of 10000ms exceeded")));

    const res = await service.getMairieCoordonnees("13004");

    expect(res.success).toBe(false);
    expect(res.error).toBe("timeout of 10000ms exceeded");
    expect(res.source).toBe("API Service Public");
    expect(res.responseTimeMs).toBeGreaterThanOrEqual(0);
  });

  it("accepte un code INSEE corse", async () => {
    repondre([fiche("Mairie - Ajaccio", "mairie")]);

    const res = await service.getMairieCoordonnees("2A004");

    expect(res.success).toBe(true);
  });

  it.each(["", "1300", "130044", '13004" or nom like "a', "2C004"])(
    "refuse le code INSEE « %s » sans appeler l'API",
    async (codeInsee: string) => {
      const res = await service.getMairieCoordonnees(codeInsee);

      expect(res.success).toBe(false);
      expect(res.error).toBe("Code INSEE invalide");
      expect(httpGet).not.toHaveBeenCalled();
    },
  );
});
