import { Injectable, Logger } from "@nestjs/common";
import { getAppConfig } from "../../../../config";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import { ApiResponse } from "../../shared/api-response.types";
import {
  PPR_FAMILLES,
  PPR_MODELES_INONDATION,
  PprApiResponse,
  PprFamille,
  PprItem,
  PprNormalized,
  PprResultNormalized,
  PprSearchParams,
} from "./ppr.types";
import {
  GEORISQUES_API_BASE_URL,
  GEORISQUES_ENDPOINTS,
  GEORISQUES_SOURCES,
  GEORISQUES_TIMEOUT_MS,
} from "../georisques.constants";

const ROUTES_PAR_FAMILLE: Record<PprFamille, string> = {
  naturel: GEORISQUES_ENDPOINTS.PPRN,
  technologique: GEORISQUES_ENDPOINTS.PPRT,
  minier: GEORISQUES_ENDPOINTS.PPRM,
};

// Un point n'est couvert que par une poignée de plans : une page suffit
const TAILLE_PAGE_PPR = 100;

// PPR dont le zonage réglementaire contient le point. Remplace /ppr, retirée par GeoRisques (ADR-0060).
@Injectable()
export class PprService {
  private readonly logger = new Logger(PprService.name);
  private readonly baseUrl: string;

  constructor(private readonly httpService: HttpService) {
    this.baseUrl = getAppConfig().externalApis.georisquesUrl ?? GEORISQUES_API_BASE_URL;
  }

  async getPpr(params: PprSearchParams): Promise<ApiResponse<PprResultNormalized>> {
    const startTime = Date.now();
    const familles = params.familles ?? PPR_FAMILLES;

    try {
      // Une famille en échec fait échouer l'ensemble : un résultat partiel passerait pour « aucun PPR »
      const parFamille = await Promise.all(
        familles.map((famille) => this.recupererFamille(famille, params)),
      );
      const ppr = parFamille.flat();

      const normalized: PprResultNormalized = {
        exposition: ppr.length > 0,
        expositionInondation: ppr.some((p) => p.concerneInondation),
        nombrePpr: ppr.length,
        ppr,
        modelesProcedure: [...new Set(ppr.map((p) => p.modeleProcedure))],
        source: GEORISQUES_SOURCES.PPR,
        dateRecuperation: new Date().toISOString(),
      };

      this.logger.log(
        `PPR: lat=${params.latitude.toFixed(5)}, lon=${params.longitude.toFixed(5)} → ` +
          `${normalized.nombrePpr} PPR (${normalized.modelesProcedure.join(", ") || "aucun"})`,
      );

      return {
        success: true,
        data: normalized,
        source: GEORISQUES_SOURCES.PPR,
        responseTimeMs: Date.now() - startTime,
      };
    } catch (error) {
      const responseTimeMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : "Erreur inconnue";

      this.logger.error(
        `Erreur API PPR pour lat=${params.latitude}, lon=${params.longitude}: ${errorMessage}`,
        (error as Error).stack,
      );

      return {
        success: false,
        error: errorMessage,
        source: GEORISQUES_SOURCES.PPR,
        responseTimeMs,
      };
    }
  }

  private async recupererFamille(
    famille: PprFamille,
    params: PprSearchParams,
  ): Promise<PprNormalized[]> {
    const url = `${this.baseUrl}${ROUTES_PAR_FAMILLE[famille]}`;

    const response = await firstValueFrom(
      this.httpService.get<PprApiResponse>(url, {
        params: {
          longitude: params.longitude,
          latitude: params.latitude,
          page_size: TAILLE_PAGE_PPR,
        },
        timeout: GEORISQUES_TIMEOUT_MS,
      }),
    );

    const data = response.data as PprApiResponse | undefined;
    if (!data || !Array.isArray(data.content)) {
      throw new Error(`Réponse PPR inattendue pour la famille ${famille}`);
    }

    return data.content.map((item) => this.normalizePpr(item, famille));
  }

  private normalizePpr(item: PprItem, famille: PprFamille): PprNormalized {
    return {
      idGaspar: item.idGaspar,
      nom: item.libPpr,
      famille,
      modeleProcedure: item.modeleProcedure,
      concerneInondation: PPR_MODELES_INONDATION.includes(item.modeleProcedure),
      enRevision: item.etatRevision === true,
      zonesReglementaires: (item.zonageReglementaire?.listTypeReg ?? []).map((zone) => ({
        code: zone.code,
        libelle: zone.libelle,
        nom: zone.nom,
      })),
      dateModification: item.dateModification ?? null,
    };
  }
}
