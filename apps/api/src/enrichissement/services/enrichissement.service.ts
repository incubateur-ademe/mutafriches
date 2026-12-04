import { Injectable, Logger } from "@nestjs/common";
import {
  CodeErreurEnrichissement,
  EnrichissementOutputDto,
  GeometrieParcelle,
  MessagesErreurEnrichissement,
  StatutEnrichissement,
} from "@mutafriches/shared-types";
import { EnrichissementRepository } from "../repositories/enrichissement.repository";
import { SiteRepository } from "../repositories/site.repository";
import { Site as SiteEvaluation } from "../../evaluation/entities/site.entity";
import { Site } from "../entities/site.entity";
import { CadastreEnrichissementService } from "./cadastre/cadastre-enrichissement.service";
import { EnergieEnrichissementService } from "./energie/energie-enrichissement.service";
import { ReseauChaleurEnrichissementService } from "./energie/reseau-chaleur-enrichissement.service";
import { TransportEnrichissementService } from "./transport/transport-enrichissement.service";
import { IteFretEnrichissementService } from "./transport/ite-fret-enrichissement.service";
import { UrbanismeEnrichissementService } from "./urbanisme/urbanisme-enrichissement.service";
import { IcuEnrichissementService } from "./climat/icu-enrichissement.service";
import { QpvEnrichissementService } from "./qpv/qpv-enrichissement.service";
import { ZaeEnrichissementService } from "./zae/zae-enrichissement.service";
import { SaturationReseauEnrEnrichissementService } from "./reseau-electrique-enr/saturation-reseau-enr-enrichissement.service";
import { RisquesNaturelsEnrichissementService } from "./risques-naturels/risques-naturels-enrichissement.service";
import { RisquesTechnologiquesEnrichissementService } from "./risques-technologiques/risques-technologiques-enrichissement.service";
import { GeoRisquesEnrichissementService } from "./georisques/georisques-enrichissement.service";
import { ZonageOrchestratorService } from "./zonage";
import { PollutionDetectionService } from "./pollution/pollution-detection.service";
import { EnrEnrichissementService } from "./enr/enr-enrichissement.service";
import { EnrCalculator } from "./enr/enr.calculator";
import { AttributaireService } from "../../attributaire/attributaire.service";
import { OptionsEnrichissement } from "./shared/enrichissement.types";

/**
 * Service principal d'enrichissement - Orchestrateur
 *
 * Responsabilités :
 * - Orchestrer l'enrichissement via tous les sous-domaines
 * - Gérer les erreurs globales
 * - Persister les résultats
 * - Construire le DTO de sortie
 *
 * Délègue toute la logique métier aux sous-domaines spécialisés
 */
@Injectable()
export class EnrichissementService {
  private readonly logger = new Logger(EnrichissementService.name);

  constructor(
    // Sous-domaines d'enrichissement
    private readonly cadastreEnrichissement: CadastreEnrichissementService,
    private readonly energieEnrichissement: EnergieEnrichissementService,
    private readonly reseauChaleurEnrichissement: ReseauChaleurEnrichissementService,
    private readonly transportEnrichissement: TransportEnrichissementService,
    private readonly iteFretEnrichissement: IteFretEnrichissementService,
    private readonly urbanismeEnrichissement: UrbanismeEnrichissementService,
    private readonly icuEnrichissement: IcuEnrichissementService,
    private readonly qpvEnrichissement: QpvEnrichissementService,
    private readonly zaeEnrichissement: ZaeEnrichissementService,
    private readonly saturationReseauEnrEnrichissement: SaturationReseauEnrEnrichissementService,
    private readonly risquesNaturelsEnrichissement: RisquesNaturelsEnrichissementService,
    private readonly risquesTechnologiquesEnrichissement: RisquesTechnologiquesEnrichissementService,
    private readonly georisquesEnrichissement: GeoRisquesEnrichissementService,
    private readonly zonageOrchestrator: ZonageOrchestratorService,
    private readonly pollutionDetection: PollutionDetectionService,
    private readonly enrEnrichissement: EnrEnrichissementService,
    private readonly enrCalculator: EnrCalculator,

    // Utilitaires
    private readonly enrichissementRepository: EnrichissementRepository,
    private readonly siteRepository: SiteRepository,
    private readonly attributaireService: AttributaireService,
  ) {}

  /**
   * Enrichit un site (mono-parcelle) depuis toutes les sources externes disponibles
   *
   * @param identifiantParcelle - Identifiant cadastral
   * @param sourceUtilisation - Source de l'utilisation (optionnel)
   * @param integrateur - Nom de l'intégrateur (optionnel)
   * @returns DTO d'enrichissement complet
   */
  async enrichir(
    identifiantParcelle: string,
    sourceUtilisation?: string,
    integrateur?: string,
    acceptDegradedCache: boolean = false,
    options: OptionsEnrichissement = {},
  ): Promise<EnrichissementOutputDto> {
    const startTime = Date.now();
    const estEssai = this.estEssai(options, identifiantParcelle);

    // 0. VERIFIER LE CACHE
    const cached = estEssai
      ? null
      : await this.enrichissementRepository.findValidCache(
          identifiantParcelle,
          acceptDegradedCache,
        );
    if (cached) {
      this.logger.log(`Cache enrichissement hit pour ${identifiantParcelle}, source: ${cached.id}`);

      // Enregistrer l'utilisation du cache pour analytics (non-bloquant)
      this.saveCachedEnrichissement(
        identifiantParcelle,
        cached.donnees,
        cached.id,
        Date.now() - startTime,
        sourceUtilisation,
        integrateur,
      );

      return cached.donnees;
    }

    this.logger.log(
      `Cache enrichissement miss pour ${identifiantParcelle}, enrichissement complet`,
    );

    const sourcesUtilisees: string[] = [];
    const champsManquants: string[] = [];
    const sourcesEchouees: string[] = [];

    let result: EnrichissementOutputDto;
    let statut = StatutEnrichissement.SUCCES;
    let messageErreur: string | undefined;
    let codeErreur: CodeErreurEnrichissement | undefined;

    try {
      // 1. CADASTRE + BDNB (obligatoire - initialise les données du site)
      this.logger.log(`Debut enrichissement: ${identifiantParcelle}`);
      const cadastreResult = await this.cadastreEnrichissement.enrichir(identifiantParcelle);

      if (!cadastreResult.site) {
        throw new Error(
          MessagesErreurEnrichissement[CodeErreurEnrichissement.CADASTRE_INTROUVABLE],
        );
      }

      const siteEval = cadastreResult.site;
      this.mergeEnrichmentResult(
        cadastreResult.result,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 2. ENERGIE (distance raccordement électrique)
      const energieResult = await this.energieEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(energieResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 2.b RESEAU DE CHALEUR URBAIN (France Chaleur Urbaine)
      const reseauChaleurResult = await this.reseauChaleurEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        reseauChaleurResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 3. TRANSPORT (distance transport en commun)
      const transportResult = await this.transportEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        transportResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 3.b ITE FRET
      const iteFretResult = await this.iteFretEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(iteFretResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 4. URBANISME (commerces, logements vacants, centre-ville)
      const urbanismeResult = await this.urbanismeEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        urbanismeResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 5. RISQUES NATURELS (RGA + Cavités)
      const risquesNaturelsResult = await this.risquesNaturelsEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        risquesNaturelsResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 6. RISQUES TECHNOLOGIQUES (SIS + ICPE)
      const risquesTechnologiquesResult = await this.risquesTechnologiquesEnrichissement.enrichir(
        siteEval,
        options,
      );
      this.mergeEnrichmentResult(
        risquesTechnologiquesResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 7. GEORISQUES RAW (13 APIs pour intégrateurs)
      const georisquesResult = await this.georisquesEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        georisquesResult.result,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );
      const risquesGeorisques = georisquesResult.data;

      // 8. ZONAGES (Environnemental, Patrimonial, Réglementaire)
      const zonagesResult = await this.zonageOrchestrator.enrichir(siteEval);
      this.mergeEnrichmentResult(
        zonagesResult.result,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 9. POLLUTION (ADEME + SIS + ICPE + CASIAS)
      const pollutionResult = await this.pollutionDetection.enrichir(siteEval, options);
      this.mergeEnrichmentResult(
        pollutionResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 10. ENR / ZAER (Zones d'Acceleration des Energies Renouvelables)
      const enrResult = await this.enrEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        enrResult.result,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );
      const zaer = enrResult.data;

      // 10.b CLIMAT / ICU (îlot de chaleur urbain, informatif)
      const icuResult = await this.icuEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(icuResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 10.c QPV (quartier prioritaire de la politique de la ville)
      const qpvResult = await this.qpvEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(qpvResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 10.d Saturation du réseau électrique pour les projets EnR
      const saturationEnrResult = await this.saturationReseauEnrEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        saturationEnrResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 10.e Zone d'activité économique (Fusac)
      const zaeResult = await this.zaeEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(zaeResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 11. CALCULER LA FIABILITE
      const sourcesUniques = [...new Set(sourcesUtilisees)];
      const champsManquantsUniques = [...new Set(champsManquants)];

      this.logger.debug(`Sources uniques (${sourcesUniques.length}): ${sourcesUniques.join(", ")}`);
      this.logger.debug(
        `Champs manquants uniques (${champsManquantsUniques.length}): ${champsManquantsUniques.join(", ")}`,
      );

      // 11. DETERMINER LE STATUT
      if (sourcesEchouees.length === 0) {
        statut = StatutEnrichissement.SUCCES;
      } else if (sourcesUtilisees.length > 0) {
        statut = StatutEnrichissement.PARTIEL;
      } else {
        statut = StatutEnrichissement.ECHEC;
      }

      // 11. CONSTRUIRE LE DTO DE SORTIE
      result = {
        // Données déduites automatiquement du site
        identifiantParcelle: siteEval.identifiantParcelle,
        codeInsee: siteEval.codeInsee,
        commune: siteEval.commune,
        surfaceSite: siteEval.surfaceSite,
        surfaceBati: siteEval.surfaceBati,
        distanceRaccordementElectrique: siteEval.distanceRaccordementElectrique,
        distanceReseauChaleur: siteEval.distanceReseauChaleur,
        risqueRetraitGonflementArgile: siteEval.risqueRetraitGonflementArgile,
        risqueCavitesSouterraines: siteEval.risqueCavitesSouterraines,
        risqueInondation: siteEval.risqueInondation,
        coordonnees: siteEval.coordonnees,
        geometrie: siteEval.geometrie,

        // Données non déductibles pour le moment
        siteEnCentreVille: siteEval.siteEnCentreVille,
        distanceAutoroute: siteEval.distanceAutoroute,
        distanceTransportCommun: siteEval.distanceTransportCommun,
        distanceIte: siteEval.distanceIte,
        distanceIteMetres: siteEval.distanceIteMetres,
        proximiteCommercesServices: siteEval.proximiteCommercesServices,
        tauxLogementsVacants: siteEval.tauxLogementsVacants,
        presenceRisquesTechnologiques: siteEval.presenceRisquesTechnologiques,
        siteReferencePollue: siteEval.siteReferencePollue ?? false,
        zonageEnvironnemental: siteEval.zonageEnvironnemental,
        zonageReglementaire: siteEval.zonageReglementaire,
        zonagePatrimonial: siteEval.zonagePatrimonial,
        trameVerteEtBleue: siteEval.trameVerteEtBleue,
        zonageAbcLogement: siteEval.zonageAbcLogement,

        // Quartier prioritaire de la politique de la ville
        siteEnQpv: siteEval.siteEnQpv,

        // Saturation du réseau électrique pour les projets EnR
        saturationReseauEnr: siteEval.saturationReseauEnr,

        // Zone d'activité économique
        siteEnZae: siteEval.siteEnZae,

        // Îlot de chaleur urbain (informatif, hors algorithme)
        ilotChaleurUrbain: siteEval.ilotChaleurUrbain,
        intensiteIlotChaleurC: siteEval.intensiteIlotChaleurC,

        // Risques GeoRisques Bruts
        risquesGeorisques,

        // Energies renouvelables
        zaer,
        zoneAccelerationEnr: this.enrCalculator.evaluer(zaer),

        // Diagnostic zonages (dev/staging uniquement)
        diagnosticZonages: zonagesResult?.diagnosticZonages,

        // Rayon ICPE d'essai (hors production, absent sinon)
        rayonIcpeTest: options.rayonIcpeMetres,

        // Métadonnées d'enrichissement
        sourcesUtilisees: sourcesUniques,
        champsManquants: champsManquantsUniques,
        sourcesEchouees: [...new Set(sourcesEchouees)],
      } as EnrichissementOutputDto;

      this.logger.log(`Enrichissement termine: ${identifiantParcelle} (statut: ${statut}`);
    } catch (error) {
      statut = StatutEnrichissement.ECHEC;
      messageErreur =
        error instanceof Error
          ? error.message
          : MessagesErreurEnrichissement[CodeErreurEnrichissement.UNKNOWN_ERROR];
      codeErreur = CodeErreurEnrichissement.ENRICHISSEMENT_FAILED;

      this.logger.error(`Erreur enrichissement ${identifiantParcelle}:`, messageErreur);
      if (estEssai) throw error;

      // Logger l'échec de manière non-bloquante
      this.saveEnrichissement(
        identifiantParcelle,
        undefined,
        undefined,
        statut,
        undefined,
        messageErreur,
        codeErreur,
        sourcesUtilisees,
        sourcesEchouees,
        Date.now() - startTime,
        sourceUtilisation,
        integrateur,
      );

      // Relancer l'erreur pour le contrôleur
      throw error;
    }

    if (estEssai) return result;

    // Logger le succès ou partiel de manière non-bloquante
    this.saveEnrichissement(
      identifiantParcelle,
      result.codeInsee,
      result.commune,
      statut,
      result,
      messageErreur,
      codeErreur,
      sourcesUtilisees,
      sourcesEchouees,
      Date.now() - startTime,
      sourceUtilisation,
      integrateur,
    );
    this.alimenterTableAttributaire([identifiantParcelle], statut, result);

    return result;
  }

  /**
   * Lecture seule du cache site : ni enrichissement, ni journalisation d'appel.
   * Sert aux traitements de masse (export CNIG) qui ne doivent pas peupler `enrichissements`.
   */
  async lireCacheSite(identifiants: string[]): Promise<EnrichissementOutputDto | null> {
    const cache = await this.siteRepository.findValidCache(identifiants, true);
    return cache?.donnees ?? null;
  }

  /**
   * Enrichit un site multi-parcellaire depuis toutes les sources externes
   *
   * Stratégie "Parcelle virtuelle" : construit une Parcelle à partir du Site
   * pour réutiliser les sous-services existants sans modification.
   *
   * Exceptions :
   * - Risques naturels : utilise les coordonnées de la parcelle prédominante
   * - Zonages : utilise géométrie union (env/patri) et prédominante (réglementaire)
   */
  async enrichirSite(
    identifiants: string[],
    sourceUtilisation?: string,
    integrateur?: string,
    acceptDegradedCache: boolean = false,
    options: OptionsEnrichissement = {},
  ): Promise<EnrichissementOutputDto> {
    const startTime = Date.now();
    const estEssai = this.estEssai(options, identifiants.join(","));

    // 0. VÉRIFIER LE CACHE SITE
    const cached = estEssai
      ? null
      : await this.siteRepository.findValidCache(identifiants, acceptDegradedCache);
    if (cached) {
      this.logger.log(`Cache site hit pour [${identifiants.join(",")}], source: ${cached.id}`);

      this.saveCachedSite(
        identifiants,
        cached.donnees,
        cached.id,
        Date.now() - startTime,
        sourceUtilisation,
        integrateur,
      );

      return cached.donnees;
    }

    this.logger.log(`Cache site miss pour [${identifiants.join(",")}], enrichissement complet`);

    const sourcesUtilisees: string[] = [];
    const champsManquants: string[] = [];
    const sourcesEchouees: string[] = [];

    let result: EnrichissementOutputDto;
    let statut = StatutEnrichissement.SUCCES;
    let messageErreur: string | undefined;
    let codeErreur: CodeErreurEnrichissement | undefined;

    try {
      // 1. CADASTRE MULTI-PARCELLAIRE (obligatoire - initialise le site)
      this.logger.log(`Début enrichissement site : ${identifiants.length} parcelle(s)`);
      const cadastreResult = await this.cadastreEnrichissement.enrichirMulti(identifiants);

      if (!cadastreResult.site) {
        throw new Error(
          MessagesErreurEnrichissement[CodeErreurEnrichissement.CADASTRE_INTROUVABLE],
        );
      }

      const site = cadastreResult.site;
      this.mergeEnrichmentResult(
        cadastreResult.result,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 2. CONSTRUIRE LE SITE D'ÉVALUATION à partir du site
      const siteEval = this.buildVirtualSiteEval(site);

      // 3. ÉNERGIE (distance raccordement électrique) -> centroïde du site
      const energieResult = await this.energieEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(energieResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 2.b RESEAU DE CHALEUR URBAIN (France Chaleur Urbaine)
      const reseauChaleurResult = await this.reseauChaleurEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        reseauChaleurResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 4. TRANSPORT -> centroïde du site
      const transportResult = await this.transportEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        transportResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 4.b ITE FRET
      const iteFretResult = await this.iteFretEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(iteFretResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 5. URBANISME -> LOVAC: commune prédominante, BPE: centroïde
      const urbanismeResult = await this.urbanismeEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        urbanismeResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 6. RISQUES NATURELS -> coordonnées de la parcelle prédominante
      const siteEvalRisquesNaturels = this.buildSiteEvalPredominante(site);
      const risquesNaturelsResult =
        await this.risquesNaturelsEnrichissement.enrichir(siteEvalRisquesNaturels);
      this.mergeEnrichmentResult(
        risquesNaturelsResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );
      // Reporter les 3 résultats sur le site d'évaluation
      siteEval.risqueRetraitGonflementArgile =
        siteEvalRisquesNaturels.risqueRetraitGonflementArgile;
      siteEval.risqueCavitesSouterraines = siteEvalRisquesNaturels.risqueCavitesSouterraines;
      siteEval.risqueInondation = siteEvalRisquesNaturels.risqueInondation;

      // 7. RISQUES TECHNOLOGIQUES -> centroïde du site
      const risquesTechnologiquesResult = await this.risquesTechnologiquesEnrichissement.enrichir(
        siteEval,
        options,
      );
      this.mergeEnrichmentResult(
        risquesTechnologiquesResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 8. GÉORISQUES RAW -> centroïde du site
      const georisquesResult = await this.georisquesEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        georisquesResult.result,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );
      const risquesGeorisques = georisquesResult.data;

      // 9. ZONAGES -> union (env/patri) + prédominante (réglementaire)
      const predominante = site.parcellePredominante;
      siteEval.geometrieReglementaire = predominante.geometrie;
      const zonagesResult = await this.zonageOrchestrator.enrichir(siteEval);
      this.mergeEnrichmentResult(
        zonagesResult.result,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 10. POLLUTION -> centroide du site
      const pollutionResult = await this.pollutionDetection.enrichir(siteEval, options);
      this.mergeEnrichmentResult(
        pollutionResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 11. ENR / ZAER -> géométrie union du site
      const enrResult = await this.enrEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        enrResult.result,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );
      const zaer = enrResult.data;

      // 11.b CLIMAT / ICU (îlot de chaleur urbain, informatif)
      const icuResult = await this.icuEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(icuResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 11.c QPV (quartier prioritaire de la politique de la ville)
      const qpvResult = await this.qpvEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(qpvResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 11.d Saturation du réseau électrique pour les projets EnR
      const saturationEnrResult = await this.saturationReseauEnrEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(
        saturationEnrResult,
        sourcesUtilisees,
        champsManquants,
        sourcesEchouees,
      );

      // 11.e Zone d'activité économique (Fusac)
      const zaeResult = await this.zaeEnrichissement.enrichir(siteEval);
      this.mergeEnrichmentResult(zaeResult, sourcesUtilisees, champsManquants, sourcesEchouees);

      // 12. DETERMINER LE STATUT
      const sourcesUniques = [...new Set(sourcesUtilisees)];
      const champsManquantsUniques = [...new Set(champsManquants)];

      if (sourcesEchouees.length === 0) {
        statut = StatutEnrichissement.SUCCES;
      } else if (sourcesUtilisees.length > 0) {
        statut = StatutEnrichissement.PARTIEL;
      } else {
        statut = StatutEnrichissement.ECHEC;
      }

      // 12. CONSTRUIRE LE DTO DE SORTIE
      result = {
        // Identification
        identifiantParcelle: site.identifiantsParcelles.join(","),
        codeInsee: site.communePredominante.codeInsee,
        commune: site.communePredominante.commune,
        coordonnees: site.centroidSite,
        geometrie: site.geometrieUnion,

        // Données multi-parcelle
        identifiantsParcelles: site.identifiantsParcelles,
        nombreParcelles: site.nombreParcelles,
        parcellePredominante: site.parcellePredominante.identifiantParcelle,
        communePredominante: site.communePredominante.commune,
        geometrieSite: site.geometrieUnion,
        geometriesParcelles: site.geometriesParcelles,

        // Données physiques
        surfaceSite: site.surfaceTotale,
        surfaceBati: site.surfaceBatieTotale,

        // Données enrichies
        distanceRaccordementElectrique: siteEval.distanceRaccordementElectrique,
        distanceReseauChaleur: siteEval.distanceReseauChaleur,
        risqueRetraitGonflementArgile: siteEval.risqueRetraitGonflementArgile,
        risqueCavitesSouterraines: siteEval.risqueCavitesSouterraines,
        risqueInondation: siteEval.risqueInondation,
        siteEnCentreVille: siteEval.siteEnCentreVille,
        distanceAutoroute: siteEval.distanceAutoroute,
        distanceTransportCommun: siteEval.distanceTransportCommun,
        distanceIte: siteEval.distanceIte,
        distanceIteMetres: siteEval.distanceIteMetres,
        proximiteCommercesServices: siteEval.proximiteCommercesServices,
        tauxLogementsVacants: siteEval.tauxLogementsVacants,
        presenceRisquesTechnologiques: siteEval.presenceRisquesTechnologiques,
        siteReferencePollue: siteEval.siteReferencePollue ?? false,
        zonageEnvironnemental: siteEval.zonageEnvironnemental,
        zonageReglementaire: siteEval.zonageReglementaire,
        zonagePatrimonial: siteEval.zonagePatrimonial,
        trameVerteEtBleue: siteEval.trameVerteEtBleue,
        zonageAbcLogement: siteEval.zonageAbcLogement,

        // Quartier prioritaire de la politique de la ville
        siteEnQpv: siteEval.siteEnQpv,

        // Saturation du réseau électrique pour les projets EnR
        saturationReseauEnr: siteEval.saturationReseauEnr,

        // Zone d'activité économique
        siteEnZae: siteEval.siteEnZae,

        // Îlot de chaleur urbain (informatif, hors algorithme)
        ilotChaleurUrbain: siteEval.ilotChaleurUrbain,
        intensiteIlotChaleurC: siteEval.intensiteIlotChaleurC,

        risquesGeorisques,

        // Energies renouvelables
        zaer,
        zoneAccelerationEnr: this.enrCalculator.evaluer(zaer),

        // Diagnostic zonages (dev/staging uniquement)
        diagnosticZonages: zonagesResult?.diagnosticZonages,

        // Rayon ICPE d'essai (hors production, absent sinon)
        rayonIcpeTest: options.rayonIcpeMetres,

        // Métadonnées
        sourcesUtilisees: sourcesUniques,
        champsManquants: champsManquantsUniques,
        sourcesEchouees: [...new Set(sourcesEchouees)],
      } as EnrichissementOutputDto;

      this.logger.log(
        `Enrichissement site termine : ${site.nombreParcelles} parcelle(s) (statut: ${statut})`,
      );
    } catch (error) {
      statut = StatutEnrichissement.ECHEC;
      messageErreur =
        error instanceof Error
          ? error.message
          : MessagesErreurEnrichissement[CodeErreurEnrichissement.UNKNOWN_ERROR];
      codeErreur = CodeErreurEnrichissement.ENRICHISSEMENT_FAILED;

      this.logger.error(`Erreur enrichissement site [${identifiants.join(",")}]:`, messageErreur);
      if (estEssai) throw error;

      this.saveSite(
        identifiants,
        undefined,
        undefined,
        undefined,
        statut,
        undefined,
        messageErreur,
        codeErreur,
        sourcesUtilisees,
        sourcesEchouees,
        Date.now() - startTime,
        sourceUtilisation,
        integrateur,
      );

      throw error;
    }

    if (estEssai) return result;

    // Persister le site enrichi (non-bloquant)
    this.saveSite(
      identifiants,
      result.codeInsee,
      result.commune,
      result.parcellePredominante,
      statut,
      result,
      messageErreur,
      codeErreur,
      sourcesUtilisees,
      sourcesEchouees,
      Date.now() - startTime,
      sourceUtilisation,
      integrateur,
    );
    this.alimenterTableAttributaire(identifiants, statut, result);

    return result;
  }

  // Un essai de rayon ICPE ne lit ni n'alimente le cache, les journaux d'appel et la table
  // attributaire : son résultat ne doit jamais être resservi à un appel normal (ADR-0059)
  private estEssai(options: OptionsEnrichissement, identifiants: string): boolean {
    if (options.rayonIcpeMetres === undefined) return false;
    this.logger.warn(
      `Essai de rayon ICPE à ${options.rayonIcpeMetres} m pour ${identifiants} : sans cache ni enregistrement`,
    );
    return true;
  }

  /**
   * Construit un SiteEvaluation virtuel à partir d'un Site multi-parcellaire
   * Utilise le centroïde du site et la commune prédominante
   */
  private buildVirtualSiteEval(site: Site): SiteEvaluation {
    const siteEval = new SiteEvaluation();
    siteEval.identifiantParcelle = site.identifiantsParcelles.join(",");
    siteEval.codeInsee = site.communePredominante.codeInsee;
    siteEval.commune = site.communePredominante.commune;
    siteEval.coordonnees = site.centroidSite;
    siteEval.geometrie = site.geometrieUnion as GeometrieParcelle | undefined;
    siteEval.surfaceSite = site.surfaceTotale;
    siteEval.surfaceBati = site.surfaceBatieTotale;
    return siteEval;
  }

  /**
   * Construit un SiteEvaluation pour les risques naturels
   * Utilise les coordonnées de la parcelle prédominante
   */
  private buildSiteEvalPredominante(site: Site): SiteEvaluation {
    const predominante = site.parcellePredominante;
    const siteEval = new SiteEvaluation();
    siteEval.identifiantParcelle = predominante.identifiantParcelle;
    siteEval.codeInsee = predominante.codeInsee;
    siteEval.commune = predominante.commune;
    siteEval.coordonnees = predominante.coordonnees;
    siteEval.geometrie = predominante.geometrie as GeometrieParcelle | undefined;
    siteEval.surfaceSite = predominante.surface;
    return siteEval;
  }

  // Rafraîchit la ligne du site s'il est évalué ou partenaire ; ignoré sinon (ADR-0053)
  private alimenterTableAttributaire(
    identifiants: string[],
    statut: StatutEnrichissement,
    donnees: EnrichissementOutputDto,
  ): void {
    if (statut === StatutEnrichissement.ECHEC) return;
    this.attributaireService.rafraichirEnArrierePlan(identifiants, {
      donnees,
      complet: statut === StatutEnrichissement.SUCCES,
    });
  }

  /**
   * Enregistre un site enrichi de manière non-bloquante
   */
  private saveSite(
    identifiants: string[],
    codeInsee: string | undefined,
    commune: string | undefined,
    parcellePredominante: string | undefined,
    statut: StatutEnrichissement,
    donnees: EnrichissementOutputDto | undefined,
    messageErreur: string | undefined,
    codeErreur: CodeErreurEnrichissement | undefined,
    sourcesReussies: string[],
    sourcesEchouees: string[],
    dureeMs: number,
    sourceUtilisation: string | undefined,
    integrateur: string | undefined,
  ): void {
    this.siteRepository
      .save({
        identifiantsCadastraux: identifiants,
        nombreParcelles: identifiants.length,
        codeInsee,
        commune,
        parcellePredominante,
        statut,
        donnees,
        messageErreur,
        codeErreur,
        sourcesReussies,
        sourcesEchouees,
        dureeMs,
        sourceUtilisation,
        integrateur,
        versionApi: "1.0",
      })
      .catch((error) => {
        this.logger.error("Erreur lors de l'enregistrement du site:", error);
      });
  }

  /**
   * Enregistre une utilisation du cache site pour analytics (non-bloquant)
   */
  private saveCachedSite(
    identifiants: string[],
    donnees: EnrichissementOutputDto,
    siteSourceId: string,
    dureeMs: number,
    sourceUtilisation: string | undefined,
    integrateur: string | undefined,
  ): void {
    this.siteRepository
      .save({
        identifiantsCadastraux: identifiants,
        nombreParcelles: identifiants.length,
        codeInsee: donnees.codeInsee,
        commune: donnees.commune,
        parcellePredominante: donnees.parcellePredominante,
        statut: StatutEnrichissement.SUCCES,
        donnees,
        sourcesReussies: donnees.sourcesUtilisees,
        sourcesEchouees: [],
        dureeMs,
        sourceUtilisation,
        integrateur,
        versionApi: "1.0",
        siteSourceId,
      })
      .catch((error) => {
        this.logger.error("Erreur lors de l'enregistrement du cache site:", error);
      });
  }

  /**
   * Fusionne le résultat d'un sous-domaine dans les tableaux globaux
   */
  private mergeEnrichmentResult(
    result: { sourcesUtilisees: string[]; sourcesEchouees: string[]; champsManquants?: string[] },
    sourcesUtilisees: string[],
    champsManquants: string[],
    sourcesEchouees: string[],
  ): void {
    sourcesUtilisees.push(...result.sourcesUtilisees);
    sourcesEchouees.push(...result.sourcesEchouees);
    if (result.champsManquants) {
      champsManquants.push(...result.champsManquants);
    }
  }

  /**
   * Enregistre l'enrichissement de manière non-bloquante
   */
  private saveEnrichissement(
    identifiantCadastral: string,
    codeInsee: string | undefined,
    commune: string | undefined,
    statut: StatutEnrichissement,
    donnees: EnrichissementOutputDto | undefined,
    messageErreur: string | undefined,
    codeErreur: CodeErreurEnrichissement | undefined,
    sourcesReussies: string[],
    sourcesEchouees: string[],
    dureeMs: number,
    sourceUtilisation: string | undefined,
    integrateur: string | undefined,
  ): void {
    // Appel non-bloquant - on ne veut pas que le log bloque l'enrichissement
    this.enrichissementRepository
      .save({
        identifiantCadastral,
        codeInsee,
        commune,
        statut,
        donnees,
        messageErreur,
        codeErreur,
        sourcesReussies,
        sourcesEchouees,
        dureeMs,
        sourceUtilisation,
        integrateur,
        versionApi: "1.0",
      })
      .catch((error) => {
        // Ne pas bloquer si le log échoue, juste logger l'erreur
        this.logger.error("Erreur lors de l'enregistrement du log enrichissement:", error);
      });
  }

  /**
   * Enregistre une utilisation du cache pour analytics (non-bloquant)
   */
  private saveCachedEnrichissement(
    identifiantCadastral: string,
    donnees: EnrichissementOutputDto,
    enrichissementSourceId: string,
    dureeMs: number,
    sourceUtilisation: string | undefined,
    integrateur: string | undefined,
  ): void {
    this.enrichissementRepository
      .save({
        identifiantCadastral,
        codeInsee: donnees.codeInsee,
        commune: donnees.commune,
        statut: StatutEnrichissement.SUCCES,
        donnees,
        sourcesReussies: donnees.sourcesUtilisees,
        sourcesEchouees: [],
        dureeMs,
        sourceUtilisation,
        integrateur,
        versionApi: "1.0",
        enrichissementSourceId,
      })
      .catch((error) => {
        this.logger.error("Erreur lors de l'enregistrement du cache enrichissement:", error);
      });
  }
}
