import { Injectable, Logger } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import { ApiResponse } from "../../shared/api-response.types";
import { ParcelleGeometry } from "../../../services/shared/geometry.types";
import {
  API_CARTO_BASE_URL,
  API_CARTO_NATURE_TIMEOUT_MS,
  ROUTES_API_CARTO_NATURE,
  RouteApiCartoNature,
} from "./api-carto-nature.constants";
import { ApiCartoNatureResponse } from "./api-carto-nature.types";

@Injectable()
export class ApiCartoNatureService {
  private readonly logger = new Logger(ApiCartoNatureService.name);

  constructor(private readonly httpService: HttpService) {}

  async queryNatura2000Habitats(
    geometry: ParcelleGeometry,
  ): Promise<ApiResponse<ApiCartoNatureResponse>> {
    return this.queryEndpoint(ROUTES_API_CARTO_NATURE.natura2000Habitats, geometry);
  }

  async queryNatura2000Oiseaux(
    geometry: ParcelleGeometry,
  ): Promise<ApiResponse<ApiCartoNatureResponse>> {
    return this.queryEndpoint(ROUTES_API_CARTO_NATURE.natura2000Oiseaux, geometry);
  }

  async queryZnieff1(geometry: ParcelleGeometry): Promise<ApiResponse<ApiCartoNatureResponse>> {
    return this.queryEndpoint(ROUTES_API_CARTO_NATURE.znieff1, geometry);
  }

  async queryZnieff2(geometry: ParcelleGeometry): Promise<ApiResponse<ApiCartoNatureResponse>> {
    return this.queryEndpoint(ROUTES_API_CARTO_NATURE.znieff2, geometry);
  }

  async queryParcNaturelRegional(
    geometry: ParcelleGeometry,
  ): Promise<ApiResponse<ApiCartoNatureResponse>> {
    return this.queryEndpoint(ROUTES_API_CARTO_NATURE.parcNaturelRegional, geometry);
  }

  async queryReservesNaturelles(
    geometry: ParcelleGeometry,
  ): Promise<ApiResponse<ApiCartoNatureResponse>> {
    return this.queryEndpoint(ROUTES_API_CARTO_NATURE.reservesNaturelles, geometry);
  }

  async queryReservesNaturellesCorse(
    geometry: ParcelleGeometry,
  ): Promise<ApiResponse<ApiCartoNatureResponse>> {
    return this.queryEndpoint(ROUTES_API_CARTO_NATURE.reservesNaturellesCorse, geometry);
  }

  private async queryEndpoint(
    endpoint: RouteApiCartoNature,
    geometry: ParcelleGeometry,
  ): Promise<ApiResponse<ApiCartoNatureResponse>> {
    const startTime = Date.now();
    const source = `API Carto Nature - ${endpoint}`;

    try {
      const response = await firstValueFrom(
        this.httpService.post<ApiCartoNatureResponse>(
          `${API_CARTO_BASE_URL}${endpoint}`,
          { geom: geometry },
          {
            timeout: API_CARTO_NATURE_TIMEOUT_MS,
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
          },
        ),
      );

      const data = response.data as ApiCartoNatureResponse | undefined;

      // Une absence de zone est une collection vide : tout autre corps est un échec
      if (!data || !Array.isArray(data.features)) {
        this.logger.warn(`Réponse inattendue de l'API Carto Nature ${endpoint}`);
        return {
          success: false,
          error: `Réponse inattendue de ${endpoint}`,
          source,
          responseTimeMs: Date.now() - startTime,
        };
      }

      return { success: true, data, source, responseTimeMs: Date.now() - startTime };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Erreur inconnue";

      // L'API répond 200 hors zone : un 404 signale une route retirée ou renommée
      const statutHttp = (error as { response?: { status?: number } } | undefined)?.response
        ?.status;
      if (statutHttp === 404) {
        this.logger.error(`Route API Carto Nature introuvable (404) : ${endpoint}`);
      } else {
        this.logger.warn(`Erreur API Carto Nature ${endpoint}: ${errorMessage}`);
      }

      return {
        success: false,
        error: `Erreur lors de l'appel à ${endpoint}: ${errorMessage}`,
        source,
        responseTimeMs: Date.now() - startTime,
      };
    }
  }
}
