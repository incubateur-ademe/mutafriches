import { Injectable, Logger } from "@nestjs/common";
import { ajouterMois } from "@mutafriches/shared-types";
import { AppConfig } from "../config";
import { IdentifiantVisiteurRepository } from "./repositories/identifiant-visiteur.repository";
import { BilanPurgeIdentifiantsVisiteursDto } from "./dto/bilan-purge-identifiants-visiteurs.dto";

@Injectable()
export class ConservationService {
  private readonly logger = new Logger(ConservationService.name);

  constructor(
    private readonly identifiantVisiteurRepository: IdentifiantVisiteurRepository,
    private readonly config: AppConfig,
  ) {}

  // Idempotent : relancer la purge le même jour n'efface rien de plus.
  async purgerIdentifiantsVisiteurs(
    maintenant: Date = new Date(),
  ): Promise<BilanPurgeIdentifiantsVisiteursDto> {
    const dureeConservationMois = this.config.conservation.identifiantVisiteurMois;
    const dateLimite = ajouterMois(maintenant, -dureeConservationMois);

    const evenements =
      await this.identifiantVisiteurRepository.effacerDesEvenementsAnterieursA(dateLimite);
    const evaluations =
      await this.identifiantVisiteurRepository.effacerDesEvaluationsAnterieuresA(dateLimite);

    this.logger.log(
      `Identifiants visiteurs antérieurs au ${dateLimite.toISOString()} effacés : ` +
        `${evenements} événements, ${evaluations} évaluations`,
    );

    return { dureeConservationMois, dateLimite: dateLimite.toISOString(), evenements, evaluations };
  }
}
