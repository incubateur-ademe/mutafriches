import { Injectable, Logger } from "@nestjs/common";
import { inArray, sql } from "drizzle-orm";
import { DatabaseService } from "../../shared/database/database.service";
import { rawParcellesPersonnesMorales } from "../../shared/database/schemas/raw-parcelles-personnes-morales.schema";
import {
  chercherCategorie,
  IdentifiantDecompose,
} from "../services/propriete/parcelles-personnes-morales.codec";
import { CategorieProprietaire } from "../services/propriete/proprietaire.calculator";

/**
 * Repository des parcelles des personnes morales (DGFiP), importées localement.
 *
 * Table alimentée par `pnpm db:parcelles-personnes-morales:import`, une ligne par commune
 * (ADR-0063). Une parcelle absente n'a pas de personne morale propriétaire connue : le plus
 * souvent, elle appartient à un particulier.
 */
@Injectable()
export class ParcellesPersonnesMoralesRepository {
  private readonly logger = new Logger(ParcellesPersonnesMoralesRepository.name);

  /** Évite de répéter l'alerte "table vide" à chaque enrichissement */
  private tableVideSignalee = false;

  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Catégorie de propriétaire de chaque parcelle, dans l'ordre reçu.
   *
   * @returns `null` pour une parcelle absente du fichier, ou `undefined` si la donnée est
   *          indisponible — lecture en échec, ou référentiel vide.
   */
  async chercherCategories(
    parcelles: readonly IdentifiantDecompose[],
  ): Promise<Array<CategorieProprietaire | null> | undefined> {
    try {
      const cles = [...new Set(parcelles.map((p) => p.cleCommune))];
      const lignes = await this.databaseService.db
        .select({
          cleCommune: rawParcellesPersonnesMorales.cleCommune,
          parcelles: rawParcellesPersonnesMorales.parcelles,
        })
        .from(rawParcellesPersonnesMorales)
        .where(inArray(rawParcellesPersonnesMorales.cleCommune, cles));

      // Un référentiel vide ne peut pas se lire comme « aucune personne morale »
      if (lignes.length < cles.length && (await this.tableEstVide())) {
        return undefined;
      }

      const parCommune = new Map(lignes.map((l) => [l.cleCommune, l.parcelles]));
      return parcelles.map((p) => {
        const contenu = parCommune.get(p.cleCommune);
        return contenu === undefined ? null : chercherCategorie(contenu, p.suffixe);
      });
    } catch (error: unknown) {
      const err = error as Error;
      this.logger.warn(`Lecture raw_parcelles_personnes_morales échouée : ${err.message}`);
      return undefined;
    }
  }

  /** Une table vide signifie que l'import n'a jamais tourné sur cet environnement. */
  private async tableEstVide(): Promise<boolean> {
    const result = await this.databaseService.db
      .select({ total: sql<number>`count(*)::int` })
      .from(rawParcellesPersonnesMorales);

    const vide = (result[0]?.total ?? 0) === 0;

    if (vide && !this.tableVideSignalee) {
      this.tableVideSignalee = true;
      this.logger.error(
        "Référentiel raw_parcelles_personnes_morales VIDE : aucun type de propriétaire ne " +
          "sera présélectionné. Lancer `pnpm db:parcelles-personnes-morales:import` sur cet " +
          "environnement.",
      );
    }

    return vide;
  }
}
