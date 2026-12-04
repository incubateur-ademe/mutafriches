import { Module } from "@nestjs/common";
import { ConservationController } from "./conservation.controller";
import { ConservationService } from "./conservation.service";
import { IdentifiantVisiteurRepository } from "./repositories/identifiant-visiteur.repository";

// Durées de conservation des données d'usage (ADR-0057)
@Module({
  controllers: [ConservationController],
  providers: [ConservationService, IdentifiantVisiteurRepository],
})
export class ConservationModule {}
