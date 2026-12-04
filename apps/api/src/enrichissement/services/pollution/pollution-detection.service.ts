import { Injectable, Logger } from "@nestjs/common";
import { RAYON_ICPE_DEFAUT_METRES, SourceEnrichissement } from "@mutafriches/shared-types";
import { Site } from "../../../evaluation/entities/site.entity";
import { AdemeSitesPolluesRepository } from "../../repositories/ademe-sites-pollues.repository";
import { SisService } from "../../adapters/georisques/sis/sis.service";
import { CasiasService } from "../../adapters/georisques/casias/casias.service";
import { IcpeService } from "../../adapters/georisques/icpe/icpe.service";
import { GEORISQUES_RAYONS_DEFAUT } from "../../adapters/georisques/georisques.constants";
import { DistancesIcpeParCategorie } from "../../adapters/georisques/icpe/icpe.types";
import { EnrichmentResult, OptionsEnrichissement } from "../shared/enrichissement.types";

/**
 * Service de détection de pollution combinant 4 sources :
 * - ADEME Sites Pollués (base PostGIS locale)
 * - GéoRisques SIS (Secteurs d'Information sur les Sols)
 * - GéoRisques ICPE (Installations Classées pour la Protection de l'Environnement)
 * - GéoRisques CASIAS (anciens sites industriels et activités de service)
 *
 * Le site est considéré comme pollué si AU MOINS UNE des conditions est vraie :
 * - Parcelle à moins de 500m d'un site ADEME
 * - Parcelle dans un secteur SIS
 * - Parcelle à moins de 500m d'une ICPE soumise à autorisation ou enregistrement, en
 *   exploitation, fermée ou d'état non renseigné (ADR-0059)
 * - Parcelle à moins de 100m d'un site CASIAS (ADR-0056)
 *
 * Pattern uniforme : enrichir(site) mute site.siteReferencePollue et retourne EnrichmentResult
 */
@Injectable()
export class PollutionDetectionService {
  private readonly logger = new Logger(PollutionDetectionService.name);

  constructor(
    private readonly ademeSitesPolluesRepository: AdemeSitesPolluesRepository,
    private readonly sisService: SisService,
    private readonly icpeService: IcpeService,
    private readonly casiasService: CasiasService,
  ) {}

  /**
   * Enrichit un site avec la détection de pollution
   *
   * Mute site.siteReferencePollue avec le résultat combiné des 4 sources
   *
   * @param site - Site à enrichir (doit avoir des coordonnées)
   * @returns Résultat de l'enrichissement (sources utilisées/échouées)
   */
  async enrichir(site: Site, options: OptionsEnrichissement = {}): Promise<EnrichmentResult> {
    const rayonIcpeMetres = options.rayonIcpeMetres ?? RAYON_ICPE_DEFAUT_METRES;
    const sourcesUtilisees: string[] = [];
    const sourcesEchouees: string[] = [];

    if (!site.coordonnees) {
      this.logger.warn(
        `Pas de coordonnées disponibles pour la détection de pollution - site ${site.identifiantParcelle}`,
      );
      sourcesEchouees.push(
        "ADEME-Sites-Pollues",
        SourceEnrichissement.GEORISQUES_SIS,
        SourceEnrichissement.GEORISQUES_ICPE,
        SourceEnrichissement.GEORISQUES_CASIAS,
      );
      site.siteReferencePollue = false;
      return { success: false, sourcesUtilisees, sourcesEchouees };
    }

    const { latitude, longitude } = site.coordonnees;
    const codeInsee = site.codeInsee;

    let pollutionAdeme = false;
    let pollutionSis = false;
    let pollutionIcpe = false;
    let pollutionCasias = false;

    // Appeler les 4 sources en parallèle
    const [ademeResult, sisResult, icpeResult, casiasResult] = await Promise.allSettled([
      this.checkAdeme(latitude, longitude, codeInsee),
      this.checkSis(latitude, longitude),
      this.checkIcpe(latitude, longitude, rayonIcpeMetres),
      this.checkCasias(latitude, longitude),
    ]);

    // 1. Traiter ADEME
    if (ademeResult.status === "fulfilled") {
      if (ademeResult.value !== null) {
        sourcesUtilisees.push("ADEME-Sites-Pollues");
        pollutionAdeme = ademeResult.value;
        this.logger.debug(`ADEME: pollué=${pollutionAdeme}`);
      } else {
        sourcesEchouees.push("ADEME-Sites-Pollues");
      }
    } else {
      sourcesEchouees.push("ADEME-Sites-Pollues");
      this.logger.warn(`Échec ADEME: ${ademeResult.reason}`);
    }

    // 2. Traiter SIS
    if (sisResult.status === "fulfilled") {
      if (sisResult.value !== null) {
        sourcesUtilisees.push(SourceEnrichissement.GEORISQUES_SIS);
        pollutionSis = sisResult.value;
        this.logger.debug(`SIS: pollué=${pollutionSis}`);
      } else {
        sourcesEchouees.push(SourceEnrichissement.GEORISQUES_SIS);
      }
    } else {
      sourcesEchouees.push(SourceEnrichissement.GEORISQUES_SIS);
      this.logger.warn(`Échec SIS: ${sisResult.reason}`);
    }

    // 3. Traiter ICPE
    if (icpeResult.status === "fulfilled") {
      if (icpeResult.value !== null) {
        sourcesUtilisees.push(SourceEnrichissement.GEORISQUES_ICPE);
        pollutionIcpe = icpeResult.value.pollue;
        this.logger.debug(
          `ICPE: pollué=${pollutionIcpe}, distance=${icpeResult.value.distancePlusProche !== undefined ? `${Math.round(icpeResult.value.distancePlusProche)}m` : "N/A"}`,
        );
      } else {
        sourcesEchouees.push(SourceEnrichissement.GEORISQUES_ICPE);
      }
    } else {
      sourcesEchouees.push(SourceEnrichissement.GEORISQUES_ICPE);
      this.logger.warn(`Échec ICPE: ${icpeResult.reason}`);
    }

    // 4. Traiter CASIAS
    if (casiasResult.status === "fulfilled" && casiasResult.value !== null) {
      sourcesUtilisees.push(SourceEnrichissement.GEORISQUES_CASIAS);
      pollutionCasias = casiasResult.value;
      this.logger.debug(`CASIAS: pollué=${pollutionCasias}`);
    } else {
      sourcesEchouees.push(SourceEnrichissement.GEORISQUES_CASIAS);
      if (casiasResult.status === "rejected") {
        this.logger.warn(`Échec CASIAS: ${casiasResult.reason}`);
      }
    }

    // Résultat final : pollué si au moins une source détecte une pollution
    const siteReferencePollue = pollutionAdeme || pollutionSis || pollutionIcpe || pollutionCasias;
    site.siteReferencePollue = siteReferencePollue;

    this.logger.log(
      `Détection pollution (lat=${latitude.toFixed(5)}, lon=${longitude.toFixed(5)}): ` +
        `ADEME=${pollutionAdeme}, SIS=${pollutionSis}, ICPE=${pollutionIcpe}, CASIAS=${pollutionCasias} ` +
        `-> siteReferencePollue=${siteReferencePollue}`,
    );

    return {
      success: sourcesUtilisees.length > 0,
      sourcesUtilisees,
      sourcesEchouees,
    };
  }

  /**
   * Vérifie la pollution via ADEME (base PostGIS locale)
   */
  private async checkAdeme(
    latitude: number,
    longitude: number,
    codeInsee?: string,
  ): Promise<boolean | null> {
    try {
      return await this.ademeSitesPolluesRepository.isSiteReferencePollue(
        latitude,
        longitude,
        codeInsee,
      );
    } catch (error) {
      this.logger.error("Erreur lors de la vérification ADEME:", error);
      return null;
    }
  }

  /**
   * Vérifie la pollution via SIS (GéoRisques API)
   */
  private async checkSis(latitude: number, longitude: number): Promise<boolean | null> {
    try {
      const result = await this.sisService.getSisByLatLon({
        latitude,
        longitude,
        rayon: GEORISQUES_RAYONS_DEFAUT.SIS,
      });

      if (!result.success || !result.data) {
        return null;
      }

      return result.data.presenceSis;
    } catch (error) {
      this.logger.error("Erreur lors de la vérification SIS:", error);
      return null;
    }
  }

  // Une installation classée a pu polluer qu'elle tourne encore ou non : la fermeture ne
  // l'écarte pas, à l'inverse de la règle des risques technologiques (ADR-0059)
  private async checkIcpe(
    latitude: number,
    longitude: number,
    rayonIcpeMetres: number,
  ): Promise<{ pollue: boolean; distancePlusProche?: number } | null> {
    try {
      const result = await this.icpeService.getIcpeByLatLon({
        latitude,
        longitude,
        rayon: GEORISQUES_RAYONS_DEFAUT.ICPE,
      });

      if (!result.success || !result.data) {
        return null;
      }

      const distancePlusProche = this.distanceIcpeClassee(result.data.distancesParCategorie);
      const pollue = distancePlusProche !== undefined && distancePlusProche <= rayonIcpeMetres;

      return {
        pollue,
        distancePlusProche,
      };
    } catch (error) {
      this.logger.error("Erreur lors de la vérification ICPE:", error);
      return null;
    }
  }

  private distanceIcpeClassee(distances: DistancesIcpeParCategorie = {}): number | undefined {
    const connues = [distances.enExploitation, distances.fermee, distances.etatNonRenseigne].filter(
      (distance): distance is number => distance !== undefined,
    );
    return connues.length > 0 ? Math.min(...connues) : undefined;
  }

  // Signalé si un site CASIAS est recensé dans le rayon seuil (ADR-0056)
  private async checkCasias(latitude: number, longitude: number): Promise<boolean | null> {
    try {
      const result = await this.casiasService.getCasiasByLatLon({
        latitude,
        longitude,
        rayon: GEORISQUES_RAYONS_DEFAUT.CASIAS,
      });

      if (!result.success || !result.data) {
        return null;
      }

      return result.data.presenceCasias;
    } catch (error) {
      this.logger.error("Erreur lors de la vérification CASIAS:", error);
      return null;
    }
  }
}
