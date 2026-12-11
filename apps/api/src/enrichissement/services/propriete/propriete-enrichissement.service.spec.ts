import { beforeEach, describe, expect, it } from "vitest";
import { Test, TestingModule } from "@nestjs/testing";
import { SourceEnrichissement, TypeProprietaire } from "@mutafriches/shared-types";
import { ProprieteEnrichissementService } from "./propriete-enrichissement.service";
import { ParcellesPersonnesMoralesRepository } from "../../repositories/parcelles-personnes-morales.repository";
import { createMockParcellesPersonnesMoralesRepository } from "../../__test-helpers__/enrichissement.mocks";
import { Site } from "../../../evaluation/entities/site.entity";

describe("ProprieteEnrichissementService", () => {
  let service: ProprieteEnrichissementService;
  let repository: ReturnType<typeof createMockParcellesPersonnesMoralesRepository>;

  function site(identifiantParcelle: string): Site {
    const nouveau = new Site();
    nouveau.identifiantParcelle = identifiantParcelle;
    return nouveau;
  }

  beforeEach(async () => {
    repository = createMockParcellesPersonnesMoralesRepository();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProprieteEnrichissementService,
        { provide: ParcellesPersonnesMoralesRepository, useValue: repository },
      ],
    }).compile();

    service = module.get<ProprieteEnrichissementService>(ProprieteEnrichissementService);
  });

  it("présume le type du propriétaire d'une parcelle détenue par une personne morale", async () => {
    const parcelle = site("49020000AK0118");
    repository.chercherCategories.mockResolvedValue(["P"]);

    const result = await service.enrichir(parcelle);

    expect(parcelle.typeProprietairePresume).toBe(TypeProprietaire.PUBLIC);
    expect(result.success).toBe(true);
    expect(result.sourcesUtilisees).toContain(SourceEnrichissement.PARCELLES_PERSONNES_MORALES);
    expect(result.champsManquants).toHaveLength(0);
    expect(repository.chercherCategories).toHaveBeenCalledWith([
      { cleCommune: "49020", suffixe: "000AK0118" },
    ]);
  });

  it("renseigne null quand la parcelle est absente du fichier", async () => {
    // null, pas undefined : la recherche a eu lieu, le propriétaire est sans doute un particulier
    const parcelle = site("49020000AK0118");
    repository.chercherCategories.mockResolvedValue([null]);

    const result = await service.enrichir(parcelle);

    expect(parcelle.typeProprietairePresume).toBeNull();
    expect(result.success).toBe(true);
    expect(result.sourcesUtilisees).toContain(SourceEnrichissement.PARCELLES_PERSONNES_MORALES);
  });

  it("agrège les parcelles d'un site multi-parcelle", async () => {
    const multi = site("49020000AK0118,49020000AK0119");
    repository.chercherCategories.mockResolvedValue(["P", "V"]);

    await service.enrichir(multi);

    expect(multi.typeProprietairePresume).toBe(TypeProprietaire.MIXTE);
    expect(repository.chercherCategories).toHaveBeenCalledWith([
      { cleCommune: "49020", suffixe: "000AK0118" },
      { cleCommune: "49020", suffixe: "000AK0119" },
    ]);
  });

  it("ne présume rien pour un site dont une parcelle est absente du fichier", async () => {
    const multi = site("49020000AK0118,49020000AK0119");
    repository.chercherCategories.mockResolvedValue(["P", null]);

    await service.enrichir(multi);

    expect(multi.typeProprietairePresume).toBeNull();
  });

  it("laisse la donnée indisponible quand le référentiel ne répond pas", async () => {
    const parcelle = site("49020000AK0118");
    repository.chercherCategories.mockResolvedValue(undefined);

    const result = await service.enrichir(parcelle);

    expect(parcelle.typeProprietairePresume).toBeUndefined();
    expect(result.success).toBe(false);
    expect(result.sourcesEchouees).toContain(SourceEnrichissement.PARCELLES_PERSONNES_MORALES);
    expect(result.champsManquants).toContain("typeProprietairePresume");
  });

  it("n'interroge pas le référentiel pour un identifiant inexploitable", async () => {
    const result = await service.enrichir(site("49020000AK0118,invalide"));

    expect(result.success).toBe(false);
    expect(result.sourcesEchouees).toContain(SourceEnrichissement.PARCELLES_PERSONNES_MORALES);
    expect(repository.chercherCategories).not.toHaveBeenCalled();
  });
});
