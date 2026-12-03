import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import {
  EnrichirParcelleInputDto,
  EnrichissementOutputDto,
  CalculerMutabiliteInputDto,
  MutabiliteOutputDto,
  DonneesComplementairesInputDto,
  OrigineUtilisation,
  SourceUtilisation,
  listerChampsComplementairesManquants,
} from "@mutafriches/shared-types";
import { EnrichissementService } from "../../enrichissement/services/enrichissement.service";
import { CalculService, CalculOptions } from "./calcul.service";
import { Site } from "../entities/site.entity";
import { Evaluation } from "../entities/evaluation.entity";
import { EvaluationRepository } from "../repositories/evaluation.repository";
import { VERSION_COURANTE } from "./algorithme/versions";
import { AttributaireService } from "../../attributaire/attributaire.service";
import { getAppConfig } from "../../config";

/**
 * Service orchestrateur principal
 * Coordonne l'enrichissement, le calcul et la sauvegarde des évaluations
 */
@Injectable()
export class OrchestrateurService {
  private readonly logger = new Logger(OrchestrateurService.name);

  constructor(
    private readonly enrichissementService: EnrichissementService,
    private readonly calculService: CalculService,
    private readonly evaluationRepository: EvaluationRepository,
    private readonly attributaireService: AttributaireService,
  ) {}

  /**
   * Valide le corps de la requête avant tout accès au cache ou à la base.
   * Une entrée incomplète est une erreur d'appelant : 400 nommant les champs, jamais 500.
   */
  private validerEntree(input: CalculerMutabiliteInputDto): void {
    if (!input?.donneesEnrichies) {
      throw new BadRequestException({
        code: "DONNEES_ENRICHIES_MANQUANTES",
        message: "Données enrichies manquantes dans la requête",
      });
    }

    const champsManquants = listerChampsComplementairesManquants(input.donneesComplementaires);

    if (champsManquants.length > 0) {
      this.logger.warn(`Données complémentaires incomplètes : ${champsManquants.join(", ")}`);
      throw new BadRequestException({
        code: "DONNEES_COMPLEMENTAIRES_INCOMPLETES",
        message:
          'Données complémentaires incomplètes. Utiliser la valeur "ne-sait-pas" pour une information non connue.',
        champsManquants,
      });
    }
  }

  /**
   * Vérifie les invariants du Site construit (identification et surface).
   */
  private validerSite(site: Site): void {
    const champsManquants = site.champsEssentielsManquants();

    if (champsManquants.length > 0) {
      this.logger.warn(`Données d'identification incomplètes : ${champsManquants.join(", ")}`);
      throw new BadRequestException({
        code: "DONNEES_ENRICHIES_INCOMPLETES",
        message: "Données d'identification du site incomplètes",
        champsManquants,
      });
    }
  }

  /**
   * Enrichit un site (1 ou plusieurs parcelles) avec les données externes
   */
  async enrichirSite(input: EnrichirParcelleInputDto): Promise<EnrichissementOutputDto> {
    // Délègue à l'enrichissement service
    return await this.enrichissementService.enrichir(input.identifiant);
  }

  /**
   * Calcule la mutabilité d'un site
   */
  async calculerMutabilite(
    input: CalculerMutabiliteInputDto,
    options?: {
      modeDetaille?: boolean;
      sansEnrichissement?: boolean;
      origine?: OrigineUtilisation;
      versionAlgorithme?: string;
    },
  ): Promise<MutabiliteOutputDto> {
    // Validation avant toute autre opération : le cache déréférence les données
    // complémentaires, un bloc incomplet y produirait un 500 au lieu d'un 400 explicite.
    this.validerEntree(input);

    // identifiantParcelle du DTO contient l'identifiant du site (contrat API public inchangé)
    const siteId = input.donneesEnrichies.identifiantParcelle;
    const nombreParcelles = input.donneesEnrichies.nombreParcelles;

    // Enrichissement obtenu avec un rayon ICPE d'essai (hors production) : ni cache ni
    // persistance, le résultat ne doit jamais être resservi à un appel normal (ADR-0057)
    const estEssai =
      input.donneesEnrichies.rayonIcpeTest !== undefined &&
      getAppConfig().runtime.reglagesDeTestAutorises;

    // Bypass du cache si version non courante (comparaison = transient) ou si le détail est
    // demandé : le cache ne stocke pas detailsCalcul, un hit renverrait un résultat sans détail.
    const utiliserCache = !options?.versionAlgorithme && !options?.modeDetaille && !estEssai;

    // 0. VERIFIER LE CACHE
    const cached = utiliserCache
      ? await this.evaluationRepository.findValidCache(siteId, input.donneesComplementaires)
      : null;

    if (cached) {
      this.logger.log(`Cache evaluation hit pour site ${siteId}, source: ${cached.id}`);

      // Origine par défaut si non fournie
      const origine = options?.origine || { source: SourceUtilisation.API_DIRECTE };

      // Enregistrer l'utilisation du cache pour analytics
      // On re-tague avec la version qui a produit les resultats reutilises (cache = pas de surcharge)
      const evaluation = new Evaluation(
        siteId,
        input.donneesEnrichies.codeInsee,
        input.donneesEnrichies,
        input.donneesComplementaires,
        cached.resultats,
        origine,
        nombreParcelles,
        input.visitorId,
        cached.versionAlgorithme ?? VERSION_COURANTE,
      );

      const evaluationId = await this.evaluationRepository.save(evaluation, cached.id);
      this.attributaireService.rafraichirEnArrierePlan(siteId.split(","));

      return {
        ...cached.resultats,
        evaluationId,
      };
    }

    this.logger.log(`Cache evaluation miss pour site ${siteId}, calcul complet`);

    // Crée l'entité Site selon le mode
    let site: Site;

    if (options?.sansEnrichissement) {
      // Mode sans enrichissement : utilise directement l'input
      // Utilisé pour les tests avec des données complètes
      site = Site.fromInput(input);
    } else {
      // Mode normal : crée depuis l'enrichissement
      site = Site.fromEnrichissement(input.donneesEnrichies, input.donneesComplementaires);
    }

    this.validerSite(site);

    // Lance le calcul
    const resultats = await this.calculService.calculer(site, options);

    if (estEssai) {
      this.logger.warn(
        `Évaluation d'essai (rayon ICPE ${input.donneesEnrichies.rayonIcpeTest} m) pour ${siteId} : non enregistrée`,
      );
      return resultats;
    }

    // Origine par défaut si non fournie
    const origine = options?.origine || { source: SourceUtilisation.API_DIRECTE };

    // Version réellement utilisée : surcharge éventuelle, sinon version courante du registre
    const versionAlgorithmeUtilisee = options?.versionAlgorithme ?? VERSION_COURANTE;

    // Création d'une évaluation de mutabilité
    const evaluation = new Evaluation(
      siteId,
      site.codeInsee,
      input.donneesEnrichies,
      input.donneesComplementaires,
      resultats,
      origine,
      nombreParcelles,
      input.visitorId,
      versionAlgorithmeUtilisee,
    );

    // Sauvegarde l'évaluation et retourne l'id
    const evaluationId = await this.evaluationRepository.save(evaluation);
    this.attributaireService.rafraichirEnArrierePlan(siteId.split(","));

    return {
      ...resultats,
      evaluationId,
    };
  }

  /**
   * Enrichit ET calcule en une seule fois
   */
  async evaluerSite(
    identifiant: string,
    donneesComplementaires: DonneesComplementairesInputDto,
    origine?: OrigineUtilisation,
  ): Promise<{
    enrichissement: EnrichissementOutputDto;
    mutabilite: MutabiliteOutputDto;
    evaluationId?: string;
  }> {
    // 1. Enrichissement
    const enrichissement = await this.enrichirSite({ identifiant });

    // 2. Calcul
    const mutabilite = await this.calculerMutabilite({
      donneesEnrichies: enrichissement,
      donneesComplementaires,
    });

    // Origine par défaut si non fournie
    const origineFinale = origine || { source: SourceUtilisation.API_DIRECTE };

    // 3. Sauvegarde
    const evaluation = new Evaluation(
      enrichissement.identifiantParcelle,
      enrichissement.codeInsee,
      enrichissement,
      donneesComplementaires,
      mutabilite,
      origineFinale,
      enrichissement.nombreParcelles,
    );

    const evaluationId = await this.evaluationRepository.save(evaluation);

    return {
      enrichissement,
      mutabilite,
      evaluationId,
    };
  }

  /**
   * Récupère une évaluation existante
   */
  async recupererEvaluation(evaluationId: string): Promise<Evaluation | null> {
    return await this.evaluationRepository.findById(evaluationId);
  }

  /**
   * Compare les résultats de mutabilité pour plusieurs versions de l'algorithme
   * Pas de cache, pas de persistance (comparaison = transient)
   */
  async comparerMutabilite(
    input: CalculerMutabiliteInputDto,
    versions: string[],
    options?: { sansEnrichissement?: boolean },
  ): Promise<Record<string, MutabiliteOutputDto>> {
    this.validerEntree(input);

    // Crée le site une seule fois
    let site: Site;
    if (options?.sansEnrichissement) {
      site = Site.fromInput(input);
    } else {
      site = Site.fromEnrichissement(input.donneesEnrichies, input.donneesComplementaires);
    }

    this.validerSite(site);

    // Calculer en parallèle pour chaque version
    const resultats = await Promise.all(
      versions.map(async (version) => {
        const calcOptions: CalculOptions = {
          modeDetaille: true,
          versionAlgorithme: version,
        };
        const resultat = await this.calculService.calculer(site, calcOptions);
        return { version, resultat };
      }),
    );

    // Construire le record version -> résultat
    const comparaison: Record<string, MutabiliteOutputDto> = {};
    for (const { version, resultat } of resultats) {
      comparaison[version] = resultat;
    }

    return comparaison;
  }
}
