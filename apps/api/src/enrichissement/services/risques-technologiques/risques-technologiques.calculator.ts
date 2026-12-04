import { Injectable, Logger } from "@nestjs/common";
import { RAYON_ICPE_DEFAUT_METRES } from "@mutafriches/shared-types";

// Règle des risques technologiques : logique pure, sans effet de bord (ADR-0059)
@Injectable()
export class RisquesTechnologiquesCalculator {
  private readonly logger = new Logger(RisquesTechnologiquesCalculator.name);

  /**
   * Risque si un secteur d'information sur les sols est présent, ou si une installation
   * classée (autorisation ou enregistrement) en exploitation se trouve dans le rayon.
   *
   * @param distanceIcpeEnExploitation - mètres, undefined si aucune dans le rayon de recherche
   */
  evaluer(
    presenceSis: boolean,
    distanceIcpeEnExploitation?: number,
    rayonIcpeMetres: number = RAYON_ICPE_DEFAUT_METRES,
  ): boolean {
    if (presenceSis) {
      this.logger.debug("Risque technologique : oui (présence SIS)");
      return true;
    }

    if (distanceIcpeEnExploitation !== undefined && distanceIcpeEnExploitation <= rayonIcpeMetres) {
      this.logger.debug(
        `Risque technologique : oui (ICPE en exploitation à ${Math.round(distanceIcpeEnExploitation)} m)`,
      );
      return true;
    }

    this.logger.debug(
      `Risque technologique : non (pas de SIS, aucune ICPE en exploitation à moins de ${rayonIcpeMetres} m)`,
    );
    return false;
  }
}
