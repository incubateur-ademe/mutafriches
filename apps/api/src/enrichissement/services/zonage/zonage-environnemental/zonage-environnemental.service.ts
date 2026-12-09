import { Injectable, Logger } from "@nestjs/common";
import { SourceEnrichissement } from "@mutafriches/shared-types";
import { ApiCartoNatureService } from "../../../adapters/api-carto/nature/api-carto-nature.service";
import {
  ApiCartoNatureFeature,
  ApiCartoNatureResponse,
} from "../../../adapters/api-carto/nature/api-carto-nature.types";
import { ApiResponse } from "../../../adapters/shared/api-response.types";
import { ParcelleGeometry } from "../../shared/geometry.types";
import { EnrichmentResult } from "../../shared/enrichissement.types";
import { ZonageEnvironnementalCalculator } from "./zonage-environnemental.calculator";
import {
  EvaluationZonageEnvironnemental,
  ResultatNatura2000,
  ResultatZnieff,
  ResultatParcNaturel,
  ResultatReserveNaturelle,
} from "./zonage-environnemental.types";

// Zones renvoyées par une route, ou null si l'appel a échoué (à ne jamais lire comme une absence)
type ZonesRoute = ApiCartoNatureFeature[] | null;

/**
 * Service d'enrichissement du sous-domaine Zonage Environnemental
 *
 * Responsabilités :
 * - Appeler les routes API Carto Nature en parallèle
 * - Transformer les réponses API en résultats structurés
 * - Utiliser le calculator pour évaluer le zonage final
 */
@Injectable()
export class ZonageEnvironnementalService {
  private readonly logger = new Logger(ZonageEnvironnementalService.name);

  constructor(
    private readonly apiCartoNatureService: ApiCartoNatureService,
    private readonly calculator: ZonageEnvironnementalCalculator,
  ) {}

  async enrichir(geometry: ParcelleGeometry): Promise<{
    result: EnrichmentResult;
    evaluation: EvaluationZonageEnvironnemental;
  }> {
    const api = this.apiCartoNatureService;
    const routes = await Promise.all([
      this.interroger(() => api.queryNatura2000Habitats(geometry)),
      this.interroger(() => api.queryNatura2000Oiseaux(geometry)),
      this.interroger(() => api.queryZnieff1(geometry)),
      this.interroger(() => api.queryZnieff2(geometry)),
      this.interroger(() => api.queryParcNaturelRegional(geometry)),
      this.interroger(() => api.queryReservesNaturelles(geometry)),
      this.interroger(() => api.queryReservesNaturellesCorse(geometry)),
    ]);
    const [habitats, oiseaux, znieff1, znieff2, pnr, reserves, reservesCorse] = routes;

    const natura2000 = this.evaluerNatura2000(habitats, oiseaux);
    const znieff = this.evaluerZnieff(znieff1, znieff2);
    const parcNaturel = this.evaluerParcNaturel(pnr);
    const reserveNaturelle = this.evaluerReserveNaturelle(reserves, reservesCorse);

    const zonageFinal = this.calculator.evaluer(natura2000, znieff, parcNaturel, reserveNaturelle);

    const nbEchecs = routes.filter((zones) => zones === null).length;
    const sourcesUtilisees =
      nbEchecs < routes.length ? [SourceEnrichissement.API_CARTO_NATURE] : [];
    const sourcesEchouees = nbEchecs > 0 ? [SourceEnrichissement.API_CARTO_NATURE] : [];
    const champsManquants = zonageFinal === undefined ? ["zonageEnvironnemental"] : [];

    if (zonageFinal === undefined) {
      this.logger.warn(
        `Zonage environnemental indéterminé : ${nbEchecs} route(s) API Carto Nature en échec sur ${routes.length}`,
      );
    } else {
      this.logger.log(`Zonage environnemental final: ${zonageFinal}`);
    }

    return {
      result: {
        success: sourcesUtilisees.length > 0,
        sourcesUtilisees,
        sourcesEchouees,
        champsManquants,
      },
      evaluation: { natura2000, znieff, parcNaturel, reserveNaturelle, zonageFinal },
    };
  }

  private async interroger(
    appel: () => Promise<ApiResponse<ApiCartoNatureResponse>>,
  ): Promise<ZonesRoute> {
    try {
      const reponse = await appel();
      return reponse.success && reponse.data ? reponse.data.features : null;
    } catch (error: unknown) {
      const err = error as Error;
      this.logger.warn(`Appel API Carto Nature en erreur : ${err.message}`);
      return null;
    }
  }

  // Une zone trouvée suffit à conclure ; l'absence exige que toutes les routes aient répondu
  private compter(...routes: ZonesRoute[]): { present: boolean; nombre: number } | null {
    const nombre = routes.reduce((total, zones) => total + (zones?.length ?? 0), 0);
    if (nombre > 0) return { present: true, nombre };
    return routes.some((zones) => zones === null) ? null : { present: false, nombre: 0 };
  }

  private evaluerNatura2000(habitats: ZonesRoute, oiseaux: ZonesRoute): ResultatNatura2000 | null {
    const zones = this.compter(habitats, oiseaux);
    return zones && { present: zones.present, nombreZones: zones.nombre };
  }

  private evaluerZnieff(znieff1: ZonesRoute, znieff2: ZonesRoute): ResultatZnieff | null {
    const zones = this.compter(znieff1, znieff2);
    return (
      zones && {
        present: zones.present,
        type1: (znieff1?.length ?? 0) > 0,
        type2: (znieff2?.length ?? 0) > 0,
        nombreZones: zones.nombre,
      }
    );
  }

  // Les parcs nationaux (route /nature/pn) ne sont pas interrogés : cf. docs/SUJETS-A-TRAITER.md
  private evaluerParcNaturel(pnr: ZonesRoute): ResultatParcNaturel | null {
    if (pnr === null) return null;
    if (pnr.length === 0) return { present: false, type: null };
    return {
      present: true,
      type: "regional",
      nom: pnr[0]?.properties?.nom as string | undefined,
    };
  }

  private evaluerReserveNaturelle(
    reserves: ZonesRoute,
    reservesCorse: ZonesRoute,
  ): ResultatReserveNaturelle | null {
    const zones = this.compter(reserves, reservesCorse);
    return zones && { present: zones.present, nombreReserves: zones.nombre };
  }
}
