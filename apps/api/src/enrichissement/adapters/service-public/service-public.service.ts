import { Injectable, Logger } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import { Coordonnees } from "@mutafriches/shared-types";

import { ApiResponse } from "../shared/api-response.types";
import {
  CODE_INSEE_REGEX,
  SERVICE_PUBLIC_CHAMPS,
  SERVICE_PUBLIC_LIMITE_FICHES,
  SERVICE_PUBLIC_RECORDS_URL,
  SERVICE_PUBLIC_SOURCE,
  SERVICE_PUBLIC_TIMEOUT_MS,
  TYPE_SERVICE_MAIRIE,
} from "./service-public.constants";
import {
  ServicePublicServiceResponse,
  ServicePublicApiResponse,
  ServicePublicRecord,
  ServicePublicAdresseItem,
  ServicePublicPivotItem,
} from "./service-public.types";

/**
 * Adapter pour l'API Annuaire Service Public (version OpenDataSoft)
 * https://www.data.gouv.fr/dataservices/api-annuaire-de-ladministration-et-des-services-publics/
 * https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/console
 * Source officielle pour les coordonnées des mairies françaises
 */
@Injectable()
export class ServicePublicService {
  private readonly logger = new Logger(ServicePublicService.name);

  constructor(private readonly httpService: HttpService) {}

  // Coordonnées GPS de la mairie principale d'une commune
  async getMairieCoordonnees(
    codeInsee: string,
  ): Promise<ApiResponse<ServicePublicServiceResponse>> {
    const startTime = Date.now();

    // Le code est interpolé dans la clause `where` : on refuse tout autre format
    if (!CODE_INSEE_REGEX.test(codeInsee)) {
      return this.echec("Code INSEE invalide", startTime);
    }

    try {
      // Filtre serveur sur le type de service : une grande commune compte jusqu'à 250 fiches
      // et la mairie n'a aucune raison de figurer dans la première page.
      const params = {
        where: `code_insee_commune="${codeInsee}" and search(pivot, "${TYPE_SERVICE_MAIRIE}")`,
        select: SERVICE_PUBLIC_CHAMPS,
        limit: String(SERVICE_PUBLIC_LIMITE_FICHES),
      };

      const response = await firstValueFrom(
        this.httpService.get<ServicePublicApiResponse>(SERVICE_PUBLIC_RECORDS_URL, {
          params,
          timeout: SERVICE_PUBLIC_TIMEOUT_MS,
        }),
      );

      const data = response.data as ServicePublicApiResponse;
      const mairies = this.trierMairies(data.results ?? []);

      if (mairies.length === 0) {
        this.logger.warn(
          `Aucune fiche mairie pour ${codeInsee} (${data.total_count ?? 0} fiches renvoyées)`,
        );
        return this.echec(`Mairie non trouvée pour le code INSEE ${codeInsee}`, startTime);
      }

      for (const mairie of mairies) {
        const coordonnees = this.extractCoordonnees(mairie);
        if (!coordonnees) continue;

        this.logger.log(
          `Mairie ${mairie.nom} (${codeInsee}): lat=${coordonnees.latitude.toFixed(5)}, lon=${coordonnees.longitude.toFixed(5)}`,
        );

        return {
          success: true,
          data: {
            codeInsee,
            nomCommune: mairie.nom,
            coordonnees,
            adresse: this.buildAdresse(mairie),
          },
          source: SERVICE_PUBLIC_SOURCE,
          responseTimeMs: Date.now() - startTime,
        };
      }

      return this.echec(`Coordonnées GPS non disponibles pour ${codeInsee}`, startTime);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Erreur API Service Public";
      this.logger.warn(`Erreur API Service Public pour ${codeInsee} : ${message}`);
      return this.echec(message, startTime);
    }
  }

  private echec(error: string, startTime: number): ApiResponse<ServicePublicServiceResponse> {
    return {
      success: false,
      error,
      source: SERVICE_PUBLIC_SOURCE,
      responseTimeMs: Date.now() - startTime,
    };
  }

  // Fiches de type mairie, la principale d'abord : une commune nouvelle en compte plusieurs
  // (mairies annexes ou déléguées), numérotées par `ancien_code_pivot`.
  private trierMairies(results: ServicePublicRecord[]): ServicePublicRecord[] {
    return results
      .filter((record) => this.isMairieRecord(record))
      .sort((a, b) => this.rangMairie(a).localeCompare(this.rangMairie(b)));
  }

  // Une fiche sans rang passe après les fiches numérotées
  private rangMairie(record: ServicePublicRecord): string {
    return record.ancien_code_pivot || "~";
  }

  // Le type de service fait foi, pas le nom : « Point-justice de la mairie de … » n'est pas une mairie
  private isMairieRecord(record: ServicePublicRecord): boolean {
    if (!record.pivot) {
      return false;
    }

    try {
      const pivotData = JSON.parse(record.pivot) as ServicePublicPivotItem[];
      return pivotData.some((p) => p.type_service_local === TYPE_SERVICE_MAIRIE);
    } catch (error: unknown) {
      this.logger.warn(`Pivot illisible pour ${record.nom} : ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Extrait les coordonnées GPS depuis le champ adresse
   */
  private extractCoordonnees(record: ServicePublicRecord): Coordonnees | null {
    if (!record.adresse) {
      return null;
    }

    try {
      const adresses = JSON.parse(record.adresse) as ServicePublicAdresseItem[];

      const adressePhysique = adresses.find((a) => a.type_adresse === "Adresse");

      if (!adressePhysique) {
        return null;
      }

      const latitude = parseFloat(adressePhysique.latitude);
      const longitude = parseFloat(adressePhysique.longitude);

      if (isNaN(latitude) || isNaN(longitude)) {
        return null;
      }

      return { latitude, longitude };
    } catch (error) {
      this.logger.error(`Erreur parsing adresse pour ${record.nom}:`, (error as Error).message);
      return null;
    }
  }

  /**
   * Construit l'adresse complète à partir des données de l'API
   */
  private buildAdresse(record: ServicePublicRecord): string {
    if (!record.adresse) {
      return record.nom;
    }

    try {
      const adresses = JSON.parse(record.adresse) as ServicePublicAdresseItem[];
      const adressePhysique = adresses.find((a) => a.type_adresse === "Adresse");

      if (!adressePhysique) {
        return record.nom;
      }

      const parts: string[] = [record.nom];

      if (adressePhysique.numero_voie) {
        parts.push(adressePhysique.numero_voie);
      }
      if (adressePhysique.complement1) {
        parts.push(adressePhysique.complement1);
      }
      if (adressePhysique.complement2) {
        parts.push(adressePhysique.complement2);
      }
      if (adressePhysique.code_postal) {
        parts.push(adressePhysique.code_postal);
      }
      if (adressePhysique.nom_commune) {
        parts.push(adressePhysique.nom_commune);
      }

      return parts.join(", ");
    } catch (error) {
      this.logger.error(
        `Erreur construction adresse pour ${record.nom}:`,
        (error as Error).message,
      );
      return record.nom;
    }
  }
}
