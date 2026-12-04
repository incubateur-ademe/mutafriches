import { Controller, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiResponse, ApiSecurity, ApiTags } from "@nestjs/swagger";
import { ApiRefreshTokenGuard } from "../shared/guards";
import { ApiStandardErrors } from "../shared/swagger";
import { ConservationService } from "./conservation.service";
import { BilanPurgeIdentifiantsVisiteursDto } from "./dto/bilan-purge-identifiants-visiteurs.dto";

@ApiTags("conservation")
@Controller("api/conservation")
export class ConservationController {
  constructor(private readonly conservationService: ConservationService) {}

  // Sans paramètre : la durée vient du serveur, un appelant ne peut pas élargir la purge.
  @Post("identifiants-visiteurs/purge")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ApiRefreshTokenGuard)
  @ApiSecurity("X-Refresh-Token")
  @ApiOperation({
    summary: "Efface les identifiants visiteurs au-delà de la durée de conservation",
    description:
      "Endpoint protégé par le header `X-Refresh-Token`. Appelé chaque jour par le workflow " +
      "GitHub Actions `purge-identifiants-visiteurs.yml`. Met à NULL l'identifiant visiteur " +
      "des événements et des évaluations plus anciens que la durée de conservation " +
      "(`DUREE_CONSERVATION_VISITEUR_MOIS`, 25 mois par défaut et au plus) ; les lignes restent.",
  })
  @ApiOkResponse({ type: BilanPurgeIdentifiantsVisiteursDto })
  @ApiResponse({ status: 401, description: "Jeton manquant ou invalide" })
  @ApiStandardErrors()
  async purgerIdentifiantsVisiteurs(): Promise<BilanPurgeIdentifiantsVisiteursDto> {
    return this.conservationService.purgerIdentifiantsVisiteurs();
  }
}
