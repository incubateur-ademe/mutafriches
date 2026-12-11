import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { EnrichissementController } from "./enrichissement.controller";
import { EnrichissementService } from "./services/enrichissement.service";
import { EnrichissementRepository } from "./repositories/enrichissement.repository";
import { SiteRepository } from "./repositories/site.repository";
import { SiteGeometryService } from "./services/site/site-geometry.service";

// Services de domaine
import { CadastreEnrichissementService } from "./services/cadastre/cadastre-enrichissement.service";
import { EnergieEnrichissementService } from "./services/energie/energie-enrichissement.service";
import { ReseauChaleurEnrichissementService } from "./services/energie/reseau-chaleur-enrichissement.service";
import { TransportEnrichissementService } from "./services/transport/transport-enrichissement.service";
import { IteFretEnrichissementService } from "./services/transport/ite-fret-enrichissement.service";
import { IcuEnrichissementService } from "./services/climat/icu-enrichissement.service";
import { QpvEnrichissementService } from "./services/qpv/qpv-enrichissement.service";
import { ZaeEnrichissementService } from "./services/zae/zae-enrichissement.service";
import { ProprieteEnrichissementService } from "./services/propriete/propriete-enrichissement.service";
import { SaturationReseauEnrEnrichissementService } from "./services/reseau-electrique-enr/saturation-reseau-enr-enrichissement.service";
import { UrbanismeEnrichissementService } from "./services/urbanisme/urbanisme-enrichissement.service";
import { RisquesNaturelsEnrichissementService } from "./services/risques-naturels/risques-naturels-enrichissement.service";
import { RisquesTechnologiquesEnrichissementService } from "./services/risques-technologiques/risques-technologiques-enrichissement.service";

// Calculators
import { RisquesNaturelsCalculator } from "./services/risques-naturels/risques-naturels.calculator";
import { RisquesTechnologiquesCalculator } from "./services/risques-technologiques/risques-technologiques.calculator";

// Service Pollution
import { PollutionDetectionService } from "./services/pollution/pollution-detection.service";

// Service ENR (Energies Renouvelables)
import { EnrEnrichissementService } from "./services/enr/enr-enrichissement.service";
import { EnrCalculator } from "./services/enr/enr.calculator";
import { ZaerWfsService } from "./adapters/zaer-wfs/zaer-wfs.service";

// Services Zonage
import { ZonageOrchestratorService } from "./services/zonage/zonage-orchestrator.service";
import { ZonageEnvironnementalService } from "./services/zonage/zonage-environnemental/zonage-environnemental.service";
import { ZonageEnvironnementalCalculator } from "./services/zonage/zonage-environnemental/zonage-environnemental.calculator";
import { ZonagePatrimonialService } from "./services/zonage/zonage-patrimonial/zonage-patrimonial.service";
import { ZonagePatrimonialCalculator } from "./services/zonage/zonage-patrimonial/zonage-patrimonial.calculator";
import { ZonageReglementaireService } from "./services/zonage/zonage-reglementaire/zonage-reglementaire.service";
import { ZonageReglementaireCalculator } from "./services/zonage/zonage-reglementaire/zonage-reglementaire.calculator";

// Adapters
import { CadastreService } from "./adapters/cadastre/cadastre.service";
import { BdnbService } from "./adapters/bdnb/bdnb.service";
import { EnedisService } from "./adapters/enedis/enedis.service";
import { ServicePublicService } from "./adapters/service-public/service-public.service";
import { IgnWfsService } from "./adapters/ign-wfs/ign-wfs.service";
import { IgnItineraireService } from "./adapters/ign-itineraire/ign-itineraire.service";
import { AccesAutoroutierService } from "./services/transport/acces-autoroutier.service";

// Adapters GeoRisques
import { GeoRisquesOrchestrator } from "./services/georisques/georisques.orchestrator";
import { GeoRisquesEnrichissementService } from "./services/georisques/georisques-enrichissement.service";
import { CatnatService } from "./adapters/georisques/catnat/catnat.service";
import { RgaService } from "./adapters/georisques/rga/rga.service";
import { TriService } from "./adapters/georisques/tri/tri.service";
import { TriZonageService } from "./adapters/georisques/tri-zonage/tri-zonage.service";
import { AziService } from "./adapters/georisques/azi/azi.service";
import { PapiService } from "./adapters/georisques/papi/papi.service";
import { CavitesService } from "./adapters/georisques/cavites/cavites.service";
import { MvtService } from "./adapters/georisques/mvt/mvt.service";
import { ZonageSismiqueService } from "./adapters/georisques/zonage-sismique/zonage-sismique.service";
import { PprService } from "./adapters/georisques/ppr/ppr.service";
import { SisService } from "./adapters/georisques/sis/sis.service";
import { CasiasService } from "./adapters/georisques/casias/casias.service";
import { IcpeService } from "./adapters/georisques/icpe/icpe.service";
import { OldService } from "./adapters/georisques/old/old.service";

// Adapters API Carto
import { ApiCartoNatureService } from "./adapters/api-carto/nature/api-carto-nature.service";
import { ApiCartoGpuService } from "./adapters/api-carto/gpu/api-carto-gpu.service";

// Adapters data.gouv.fr
import { BpeRepository } from "./repositories/bpe.repository";
import { LovacRepository } from "./repositories/lovac.repository";
import { ZonageAbcRepository } from "./repositories/zonage-abc.repository";
import { TransportStopsRepository } from "./repositories/transport-stops.repository";
import { AdemeSitesPolluesRepository } from "./repositories/ademe-sites-pollues.repository";
import { IteFretRepository } from "./repositories/ite-fret.repository";
import { ReseauxChaleurRepository } from "./repositories/reseaux-chaleur.repository";
import { IcuRepository } from "./repositories/icu.repository";
import { QpvRepository } from "./repositories/qpv.repository";
import { ZaeRepository } from "./repositories/zae.repository";
import { ParcellesPersonnesMoralesRepository } from "./repositories/parcelles-personnes-morales.repository";
import { ZonesContrainteEnrRepository } from "./repositories/zones-contrainte-enr.repository";
import { BdnbCacheRepository } from "./repositories/bdnb-cache.repository";
import { SurfaceBatieService } from "./services/cadastre/surface-batie.service";
import { AttributaireCoreModule } from "../attributaire/attributaire-core.module";

@Module({
  imports: [HttpModule, AttributaireCoreModule],
  controllers: [EnrichissementController],
  providers: [
    // Service principal
    EnrichissementService,
    EnrichissementRepository,
    SiteRepository,
    SiteGeometryService,
    BpeRepository,
    LovacRepository,
    ZonageAbcRepository,
    TransportStopsRepository,
    AdemeSitesPolluesRepository,
    IteFretRepository,
    ReseauxChaleurRepository,
    IcuRepository,
    QpvRepository,
    ZaeRepository,
    ParcellesPersonnesMoralesRepository,
    ZonesContrainteEnrRepository,
    BdnbCacheRepository,

    // Services de domaine
    CadastreEnrichissementService,
    SurfaceBatieService,
    EnergieEnrichissementService,
    ReseauChaleurEnrichissementService,
    TransportEnrichissementService,
    IteFretEnrichissementService,
    IcuEnrichissementService,
    QpvEnrichissementService,
    ZaeEnrichissementService,
    ProprieteEnrichissementService,
    SaturationReseauEnrEnrichissementService,
    UrbanismeEnrichissementService,
    RisquesNaturelsEnrichissementService,
    RisquesTechnologiquesEnrichissementService,
    ServicePublicService,
    IgnWfsService,
    IgnItineraireService,
    AccesAutoroutierService,

    // Calculators
    RisquesNaturelsCalculator,
    RisquesTechnologiquesCalculator,

    // Service Pollution
    PollutionDetectionService,

    // Service ENR
    EnrEnrichissementService,
    EnrCalculator,
    ZaerWfsService,

    // Services Zonage
    ZonageOrchestratorService,
    ZonageEnvironnementalService,
    ZonageEnvironnementalCalculator,
    ZonagePatrimonialService,
    ZonagePatrimonialCalculator,
    ZonageReglementaireService,
    ZonageReglementaireCalculator,

    // Adapters
    CadastreService,
    BdnbService,
    EnedisService,

    // Adapters GeoRisques
    GeoRisquesOrchestrator,
    GeoRisquesEnrichissementService,
    CatnatService,
    RgaService,
    TriService,
    TriZonageService,
    AziService,
    PapiService,
    CavitesService,
    MvtService,
    ZonageSismiqueService,
    PprService,
    SisService,
    CasiasService,
    IcpeService,
    OldService,

    // Adapters API Carto
    ApiCartoNatureService,
    ApiCartoGpuService,

    // Adapters data.gouv.fr
  ],
  exports: [EnrichissementService],
})
export class EnrichissementModule {}
