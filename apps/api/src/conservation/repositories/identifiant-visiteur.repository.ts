import { Injectable } from "@nestjs/common";
import { and, isNotNull, lt } from "drizzle-orm";
import { DatabaseService } from "../../shared/database/database.service";
import { evenements_utilisateur } from "../../shared/database/schemas/evenements.schema";
import { evaluations } from "../../shared/database/schemas/evaluations.schema";

// Efface l'identifiant sans supprimer la ligne : les statistiques restent, le lien entre visites
// disparaît (ADR-0057). `evaluations.utilisateur_id` porte cet identifiant depuis l'ADR-0018.
@Injectable()
export class IdentifiantVisiteurRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async effacerDesEvenementsAnterieursA(dateLimite: Date): Promise<number> {
    const lignes = await this.databaseService.db
      .update(evenements_utilisateur)
      .set({ visitorId: null })
      .where(
        and(
          isNotNull(evenements_utilisateur.visitorId),
          lt(evenements_utilisateur.dateCreation, dateLimite),
        ),
      )
      .returning({ id: evenements_utilisateur.id });
    return lignes.length;
  }

  async effacerDesEvaluationsAnterieuresA(dateLimite: Date): Promise<number> {
    const lignes = await this.databaseService.db
      .update(evaluations)
      .set({ utilisateurId: null })
      .where(and(isNotNull(evaluations.utilisateurId), lt(evaluations.dateCalcul, dateLimite)))
      .returning({ id: evaluations.id });
    return lignes.length;
  }
}
