import { ApiProperty } from "@nestjs/swagger";

export class BilanPurgeIdentifiantsVisiteursDto {
  @ApiProperty({ description: "Durée de conservation appliquée, en mois", example: 25 })
  dureeConservationMois: number;

  @ApiProperty({
    description: "Identifiants effacés sur les lignes antérieures à cette date (ISO 8601)",
    example: "2024-11-04T03:00:00.000Z",
  })
  dateLimite: string;

  @ApiProperty({ description: "Événements dont l'identifiant a été effacé", example: 0 })
  evenements: number;

  @ApiProperty({ description: "Évaluations dont l'identifiant a été effacé", example: 0 })
  evaluations: number;
}
