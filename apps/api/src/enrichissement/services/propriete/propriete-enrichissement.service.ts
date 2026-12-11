import { Injectable, Logger } from "@nestjs/common";
import { SourceEnrichissement } from "@mutafriches/shared-types";
import { Site } from "../../../evaluation/entities/site.entity";
import { ParcellesPersonnesMoralesRepository } from "../../repositories/parcelles-personnes-morales.repository";
import { EnrichmentResult } from "../shared/enrichissement.types";
import { decomposerIdentifiant, IdentifiantDecompose } from "./parcelles-personnes-morales.codec";
import { ProprietaireCalculator } from "./proprietaire.calculator";

const CHAMP = "typeProprietairePresume";

/**
 * Type de propriétaire présumé du site, d'après le fichier DGFiP des personnes morales.
 *
 * Donnée non notée : elle présélectionne le critère saisi « Type de propriétaire », que
 * l'utilisateur confirme ou corrige (ADR-0063).
 */
@Injectable()
export class ProprieteEnrichissementService {
  private readonly logger = new Logger(ProprieteEnrichissementService.name);

  constructor(private readonly repository: ParcellesPersonnesMoralesRepository) {}

  async enrichir(site: Site): Promise<EnrichmentResult> {
    const sourcesUtilisees: string[] = [];
    const sourcesEchouees: string[] = [];
    const champsManquants: string[] = [];
    const echec = (): EnrichmentResult => {
      sourcesEchouees.push(SourceEnrichissement.PARCELLES_PERSONNES_MORALES);
      champsManquants.push(CHAMP);
      return { success: false, sourcesUtilisees, sourcesEchouees, champsManquants };
    };

    // Un site multi-parcelle porte ses identifiants joints par des virgules
    const parcelles = (site.identifiantParcelle ?? "")
      .split(",")
      .filter((identifiant) => identifiant.trim() !== "")
      .map((identifiant) => decomposerIdentifiant(identifiant));

    if (parcelles.length === 0 || parcelles.includes(null)) {
      this.logger.warn(`Identifiant inexploitable pour la propriété - ${site.identifiantParcelle}`);
      return echec();
    }

    const categories = await this.repository.chercherCategories(
      parcelles as IdentifiantDecompose[],
    );

    // undefined = référentiel indisponible : on ne peut pas affirmer l'absence de personne morale
    if (categories === undefined) {
      return echec();
    }

    // null = au moins une parcelle sans personne morale propriétaire : rien n'est présumé
    site.typeProprietairePresume = ProprietaireCalculator.agregerSite(categories);
    sourcesUtilisees.push(SourceEnrichissement.PARCELLES_PERSONNES_MORALES);

    this.logger.log(
      `Propriété: type présumé ${site.typeProprietairePresume ?? "aucun"} (${site.identifiantParcelle})`,
    );

    return { success: true, sourcesUtilisees, sourcesEchouees, champsManquants };
  }
}
