import { beforeEach, describe, expect, it, vi } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { Logger } from "@nestjs/common";
import { ParcellesPersonnesMoralesRepository } from "./parcelles-personnes-morales.repository";
import { DatabaseService } from "../../shared/database/database.service";

interface LigneCommune {
  cleCommune: string;
  parcelles: string;
}

// Le mock sert deux formes d'appel : `select().from().where()` (communes) et
// `select().from()` attendu directement (comptage)
function mockDb(lignes: LigneCommune[] | Error, total = 34000) {
  const where = vi
    .fn()
    .mockImplementation(() =>
      lignes instanceof Error ? Promise.reject(lignes) : Promise.resolve(lignes),
    );
  const fromResult = {
    where,
    then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve([{ total }]).then(resolve, reject),
  };
  const from = vi.fn().mockReturnValue(fromResult);
  const select = vi.fn().mockReturnValue({ from });
  return { select, from, where };
}

async function createRepository(
  db: ReturnType<typeof mockDb>,
): Promise<ParcellesPersonnesMoralesRepository> {
  const module: TestingModule = await Test.createTestingModule({
    providers: [
      ParcellesPersonnesMoralesRepository,
      { provide: DatabaseService, useValue: { db } },
    ],
  }).compile();
  return module.get<ParcellesPersonnesMoralesRepository>(ParcellesPersonnesMoralesRepository);
}

const BEAUCOUZE: LigneCommune = { cleCommune: "49020", parcelles: "000AK118P1V" };
const AK0118 = { cleCommune: "49020", suffixe: "000AK0118" };
const AK0119 = { cleCommune: "49020", suffixe: "000AK0119" };
const AK0120 = { cleCommune: "49020", suffixe: "000AK0120" };

describe("ParcellesPersonnesMoralesRepository", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("retourne la catégorie de chaque parcelle, dans l'ordre reçu", async () => {
    const repository = await createRepository(mockDb([BEAUCOUZE]));

    await expect(repository.chercherCategories([AK0119, AK0118])).resolves.toEqual(["V", "P"]);
  });

  it("retourne null pour une parcelle absente du fichier", async () => {
    const repository = await createRepository(mockDb([BEAUCOUZE]));

    await expect(repository.chercherCategories([AK0118, AK0120])).resolves.toEqual(["P", null]);
  });

  it("n'interroge qu'une fois une commune partagée par plusieurs parcelles", async () => {
    const db = mockDb([BEAUCOUZE]);
    const repository = await createRepository(db);

    await repository.chercherCategories([AK0118, AK0119]);

    expect(db.where).toHaveBeenCalledTimes(1);
  });

  it("retourne null pour une commune sans personne morale quand le référentiel est rempli", async () => {
    const repository = await createRepository(mockDb([]));

    await expect(repository.chercherCategories([AK0118])).resolves.toEqual([null]);
  });

  it("retourne undefined et alerte une seule fois quand le référentiel est vide", async () => {
    // Table vide = import jamais lancé : « aucune personne morale » serait affirmé à tort
    const erreur = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const repository = await createRepository(mockDb([], 0));

    await expect(repository.chercherCategories([AK0118])).resolves.toBeUndefined();
    await expect(repository.chercherCategories([AK0118])).resolves.toBeUndefined();

    expect(erreur).toHaveBeenCalledTimes(1);
    expect(erreur.mock.calls[0][0]).toContain("VIDE");
  });

  it("retourne undefined si la lecture échoue", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const repository = await createRepository(mockDb(new Error("connexion perdue")));

    await expect(repository.chercherCategories([AK0118])).resolves.toBeUndefined();
  });

  it("retourne undefined si le contenu d'une commune est illisible", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const repository = await createRepository(
      mockDb([{ cleCommune: "49020", parcelles: "000AK118?" }]),
    );

    await expect(repository.chercherCategories([AK0118])).resolves.toBeUndefined();
  });
});
