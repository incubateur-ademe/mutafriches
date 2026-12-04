import { Injectable, Logger } from "@nestjs/common";
import { RAYON_ICPE_RISQUE_METRES } from "@mutafriches/shared-types";

// Règle des risques technologiques : logique pure, sans effet de bord (ADR-0059)
@Injectable()
export class RisquesTechnologiquesCalculator {
  private readonly logger = new Logger(RisquesTechnologiquesCalculator.name);

  // Risque si un SIS est présent, ou si une installation classée en exploitation est dans le
  // rayon. distanceIcpeEnExploitation : mètres, undefined si aucune n'a été trouvée
  evaluer(presenceSis: boolean, distanceIcpeEnExploitation?: number): boolean {
    if (presenceSis) {
      this.logger.debug("Risque technologique : oui (présence SIS)");
      return true;
    }

    if (
      distanceIcpeEnExploitation !== undefined &&
      distanceIcpeEnExploitation <= RAYON_ICPE_RISQUE_METRES
    ) {
      this.logger.debug(
        `Risque technologique : oui (ICPE en exploitation à ${Math.round(distanceIcpeEnExploitation)} m)`,
      );
      return true;
    }

    this.logger.debug(
      `Risque technologique : non (pas de SIS, aucune ICPE en exploitation à moins de ${RAYON_ICPE_RISQUE_METRES} m)`,
    );
    return false;
  }
}
