import { describe, it, expect, beforeEach, vi } from "vitest";
import { of, throwError } from "rxjs";
import { HttpService } from "@nestjs/axios";
import { IcpeService } from "./icpe.service";
import { GEORISQUES_SOURCES, GEORISQUES_TAILLE_PAGE_ICPE } from "../georisques.constants";

const POINT = { latitude: 47.4745, longitude: -0.6071 };

// ~111 m par millième de degré de latitude
const fiche = (
  id: string,
  decalageLatitude: number,
  champs: Record<string, unknown> = {},
): Record<string, unknown> => ({
  codeAIOT: id,
  raisonSociale: `Installation ${id}`,
  adresse1: "1 rue de l'Usine",
  adresse2: "",
  adresse3: "",
  commune: "BEAUCOUZE",
  codePostal: "49070",
  latitude: POINT.latitude + decalageLatitude,
  longitude: POINT.longitude,
  regime: "Autorisation",
  etatActivite: "En exploitation avec titre",
  statutSeveso: "Non Seveso",
  prioriteNationale: false,
  ied: false,
  inspections: [],
  date_maj: "2026-11-01",
  ...champs,
});

const reponse = (fiches: Record<string, unknown>[], totalPages = 1): { data: unknown } => ({
  data: { results: fiches.length, page: 1, total_pages: totalPages, data: fiches },
});

describe("IcpeService", () => {
  let service: IcpeService;
  let httpGet: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    httpGet = vi.fn();
    service = new IcpeService({ get: httpGet } as unknown as HttpService);
  });

  it("lit toutes les fiches du rayon en une seule page", async () => {
    httpGet.mockReturnValue(of(reponse([])));

    await service.getIcpeByLatLon({ ...POINT, rayon: 1000 });

    expect(httpGet).toHaveBeenCalledTimes(1);
    const [url, options] = httpGet.mock.calls[0] as [
      string,
      { params: Record<string, unknown>; timeout: number },
    ];
    expect(url.endsWith("/installations_classees")).toBe(true);
    expect(options.params).toMatchObject({
      latlon: "-0.6071,47.4745",
      rayon: 1000,
      page_size: GEORISQUES_TAILLE_PAGE_ICPE,
    });
    expect(options.timeout).toBeGreaterThan(0);
  });

  it("renvoie un résultat vide sans fiche", async () => {
    httpGet.mockReturnValue(of(reponse([])));

    const res = await service.getIcpeByLatLon(POINT);

    expect(res.success).toBe(true);
    expect(res.source).toBe(GEORISQUES_SOURCES.ICPE);
    expect(res.data).toMatchObject({
      presenceIcpe: false,
      nombreIcpe: 0,
      icpeProches: [],
      distancesParCategorie: {},
    });
    expect(res.data?.distancePlusProche).toBeUndefined();
  });

  it("garde la fiche la plus proche tous régimes confondus dans les données brutes", async () => {
    httpGet.mockReturnValue(
      of(
        reponse([
          fiche("EXPLOITEE", 0.004),
          fiche("DECHETTERIE", 0.001, { regime: "Non ICPE", etatActivite: null }),
        ]),
      ),
    );

    const res = await service.getIcpeByLatLon(POINT);

    expect(res.data?.nombreIcpe).toBe(2);
    expect(res.data?.plusProche?.codeAIOT).toBe("DECHETTERIE");
    expect(res.data?.icpeProches.map((icpe) => icpe.codeAIOT)).toEqual([
      "DECHETTERIE",
      "EXPLOITEE",
    ]);
    expect(Math.round(res.data?.distancePlusProche ?? 0)).toBe(111);
  });

  it("expose la distance de l'installation la plus proche par catégorie", async () => {
    httpGet.mockReturnValue(
      of(
        reponse([
          fiche("NON-ICPE", 0.0005, { regime: "Non ICPE", etatActivite: null }),
          fiche("DECLARATION", 0.001, { regime: "Autres régimes", etatActivite: null }),
          fiche("FERMEE", 0.002, { etatActivite: "En fin d'exploitation" }),
          fiche("SANS-ETAT", 0.003, { regime: "Enregistrement", etatActivite: null }),
          fiche("EXPLOITEE-LOIN", 0.006),
          fiche("EXPLOITEE", 0.004, { regime: "Enregistrement" }),
        ]),
      ),
    );

    const res = await service.getIcpeByLatLon(POINT);
    const distances = res.data?.distancesParCategorie;

    expect(Math.round(distances?.fermee ?? 0)).toBe(222);
    expect(Math.round(distances?.etatNonRenseigne ?? 0)).toBe(334);
    expect(Math.round(distances?.enExploitation ?? 0)).toBe(445);
  });

  it("n'expose aucune distance par catégorie sans installation classée", async () => {
    httpGet.mockReturnValue(
      of(reponse([fiche("DECHETTERIE", 0.004, { regime: "Non ICPE", etatActivite: null })])),
    );

    const res = await service.getIcpeByLatLon(POINT);

    expect(res.data?.presenceIcpe).toBe(true);
    expect(res.data?.distancesParCategorie).toEqual({});
  });

  it("compte les établissements Seveso sur leur libellé", async () => {
    httpGet.mockReturnValue(
      of(
        reponse([
          fiche("HAUT", 0.001, { statutSeveso: "Seveso seuil haut" }),
          fiche("BAS", 0.002, { statutSeveso: "Seveso seuil bas" }),
          fiche("NON", 0.003, { statutSeveso: "Non Seveso" }),
          fiche("VIDE", 0.004, { statutSeveso: null }),
        ]),
      ),
    );

    const res = await service.getIcpeByLatLon(POINT);

    expect(res.data?.presenceSeveso).toBe(true);
    expect(res.data?.nombreSeveso).toBe(2);
  });

  it("ne signale aucun Seveso sans établissement concerné", async () => {
    httpGet.mockReturnValue(of(reponse([fiche("NON", 0.003)])));

    const res = await service.getIcpeByLatLon(POINT);

    expect(res.data?.presenceSeveso).toBe(false);
    expect(res.data?.nombreSeveso).toBe(0);
  });

  it("renvoie un échec sans lever d'exception quand l'API échoue", async () => {
    httpGet.mockReturnValue(throwError(() => new Error("timeout of 5000ms exceeded")));

    const res = await service.getIcpeByLatLon(POINT);

    expect(res.success).toBe(false);
    expect(res.error).toBe("timeout of 5000ms exceeded");
    expect(res.source).toBe(GEORISQUES_SOURCES.ICPE);
    expect(res.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(res.data).toBeUndefined();
  });
});
