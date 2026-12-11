import { vi, type Mock } from "vitest";
import { ZoneAccelerationEnr } from "@mutafriches/shared-types";

/**
 * Mocks spécifiques au domaine Enrichissement
 */

interface MockEnrichissementService {
  enrichir: Mock;
  enrichirSite: Mock;
}

interface MockCadastreEnrichissementService {
  enrichir: Mock;
  enrichirMulti: Mock;
}

interface MockCadastreService {
  getParcelleInfo: Mock;
}

interface MockSurfaceBatieService {
  getSurfaces: Mock;
}

interface MockEnergieEnrichissementService {
  enrichir: Mock;
}

interface MockReseauChaleurEnrichissementService {
  enrichir: Mock;
}

interface MockEnedisService {
  getDistanceRaccordement: Mock;
}

interface MockTransportEnrichissementService {
  enrichir: Mock;
}

interface MockIteFretEnrichissementService {
  enrichir: Mock;
}

interface MockIteFretRepository {
  findIteProche: Mock;
  count: Mock;
}

interface MockUrbanismeEnrichissementService {
  enrichir: Mock;
}

interface MockZonageAbcRepository {
  findByCodeInsee: Mock;
}

interface MockIcuRepository {
  findZoneProche: Mock;
  communeEstCouverte: Mock;
}

interface MockIcuEnrichissementService {
  enrichir: Mock;
}

interface MockQpvRepository {
  findQuartierContenant: Mock;
}

interface MockQpvEnrichissementService {
  enrichir: Mock;
}

interface MockZaeRepository {
  estDansZae: Mock;
}

interface MockZaeEnrichissementService {
  enrichir: Mock;
}

interface MockParcellesPersonnesMoralesRepository {
  chercherCategories: Mock;
}

interface MockProprieteEnrichissementService {
  enrichir: Mock;
}

interface MockZonesContrainteEnrRepository {
  findStatutZoneContenant: Mock;
}

interface MockSaturationReseauEnrEnrichissementService {
  enrichir: Mock;
}

interface MockRisquesNaturelsEnrichissementService {
  enrichir: Mock;
}

interface MockRisquesNaturelsCalculator {
  transformRgaToRisque: Mock;
  transformCavitesToRisque: Mock;
  evaluerInondation: Mock;
}

interface MockRgaService {
  getRga: Mock;
}

interface MockCavitesService {
  getCavites: Mock;
}

interface MockTriService {
  getTri: Mock;
}

interface MockAziService {
  getAzi: Mock;
}

interface MockPapiService {
  getPapi: Mock;
}

interface MockPprService {
  getPpr: Mock;
}

interface MockRisquesTechnologiquesEnrichissementService {
  enrichir: Mock;
}

interface MockRisquesTechnologiquesCalculator {
  evaluer: Mock;
}

interface MockSisService {
  getSisByLatLon: Mock;
}

interface MockIcpeService {
  getIcpeByLatLon: Mock;
}

interface MockCasiasService {
  getCasiasByLatLon: Mock;
}

interface MockGeoRisquesEnrichissementService {
  enrichir: Mock;
}

interface MockGeoRisquesOrchestrator {
  fetchAll: Mock;
}

interface MockFiabiliteCalculator {
  calculate: Mock;
}

interface MockEnrichissementRepository {
  save: Mock;
  findById: Mock;
  findValidCache: Mock;
}

interface MockZonageOrchestratorService {
  enrichir: Mock;
}

interface MockSiteRepository {
  save: Mock;
  findValidCache: Mock;
}

interface MockSiteGeometryService {
  construireSite: Mock;
}

interface MockAdemeSitesPolluesRepository {
  isSiteReferencePollue: Mock;
  findSitePlusProche: Mock;
  count: Mock;
}

interface MockEnrEnrichissementService {
  enrichir: Mock;
}

interface MockEnrCalculator {
  evaluer: Mock;
}

interface MockPollutionDetectionService {
  enrichir: Mock;
}

/**
 * Mock du EnrichissementService (orchestrateur principal)
 */
export function createMockEnrichissementService(): MockEnrichissementService {
  return {
    enrichir: vi.fn(),
    enrichirSite: vi.fn(),
  };
}

/**
 * Mock du CadastreEnrichissementService
 */
export function createMockCadastreEnrichissementService(): MockCadastreEnrichissementService {
  return {
    enrichir: vi.fn(),
    enrichirMulti: vi.fn(),
  };
}

/**
 * Mock du CadastreService (adapter)
 */
export function createMockCadastreService(): MockCadastreService {
  return {
    getParcelleInfo: vi.fn(),
  };
}

/**
 * Mock du SurfaceBatieService
 */
export function createMockSurfaceBatieService(): MockSurfaceBatieService {
  return {
    getSurfaces: vi.fn(),
  };
}

/**
 * Mock du EnergieEnrichissementService
 */
export function createMockEnergieEnrichissementService(): MockEnergieEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du ReseauChaleurEnrichissementService
 */
export function createMockReseauChaleurEnrichissementService(): MockReseauChaleurEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du EnedisService
 */
export function createMockEnedisService(): MockEnedisService {
  return {
    getDistanceRaccordement: vi.fn(),
  };
}

/**
 * Mock du TransportEnrichissementService
 */
export function createMockTransportEnrichissementService(): MockTransportEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du IteFretEnrichissementService
 */
export function createMockIteFretEnrichissementService(): MockIteFretEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du IteFretRepository
 */
export function createMockIteFretRepository(): MockIteFretRepository {
  return {
    findIteProche: vi.fn(),
    count: vi.fn(),
  };
}

/**
 * Mock du UrbanismeEnrichissementService
 */
export function createMockUrbanismeEnrichissementService(): MockUrbanismeEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du RisquesNaturelsEnrichissementService
 */
export function createMockRisquesNaturelsEnrichissementService(): MockRisquesNaturelsEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du RisquesNaturelsCalculator
 */
export function createMockRisquesNaturelsCalculator(): MockRisquesNaturelsCalculator {
  return {
    transformRgaToRisque: vi.fn(),
    transformCavitesToRisque: vi.fn(),
    evaluerInondation: vi.fn(),
  };
}

/**
 * Mock du RgaService
 */
export function createMockRgaService(): MockRgaService {
  return {
    getRga: vi.fn(),
  };
}

/**
 * Mock du CavitesService
 */
export function createMockCavitesService(): MockCavitesService {
  return {
    getCavites: vi.fn(),
  };
}

/**
 * Mock du TriService
 */
export function createMockTriService(): MockTriService {
  return {
    getTri: vi.fn(),
  };
}

/**
 * Mock du AziService
 */
export function createMockAziService(): MockAziService {
  return {
    getAzi: vi.fn(),
  };
}

/**
 * Mock du PapiService
 */
export function createMockPapiService(): MockPapiService {
  return {
    getPapi: vi.fn(),
  };
}

/**
 * Mock du PprService
 */
export function createMockPprService(): MockPprService {
  return {
    getPpr: vi.fn(),
  };
}

/**
 * Mock du RisquesTechnologiquesEnrichissementService
 */
export function createMockRisquesTechnologiquesEnrichissementService(): MockRisquesTechnologiquesEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du RisquesTechnologiquesCalculator
 */
export function createMockRisquesTechnologiquesCalculator(): MockRisquesTechnologiquesCalculator {
  return {
    evaluer: vi.fn(),
  };
}

/**
 * Mock du SisService
 */
export function createMockSisService(): MockSisService {
  return {
    getSisByLatLon: vi.fn(),
  };
}

/**
 * Mock du IcpeService
 */
export function createMockIcpeService(): MockIcpeService {
  return {
    getIcpeByLatLon: vi.fn(),
  };
}

/**
 * Mock du CasiasService
 */
export function createMockCasiasService(): MockCasiasService {
  return {
    getCasiasByLatLon: vi.fn(),
  };
}

/**
 * Mock du GeoRisquesEnrichissementService
 */
export function createMockGeoRisquesEnrichissementService(): MockGeoRisquesEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du GeoRisquesOrchestrator
 */
export function createMockGeoRisquesOrchestrator(): MockGeoRisquesOrchestrator {
  return {
    fetchAll: vi.fn(),
  };
}

/**
 * Mock du FiabiliteCalculator
 */
export function createMockFiabiliteCalculator(): MockFiabiliteCalculator {
  return {
    calculate: vi.fn(),
  };
}

/**
 * Mock du EnrichissementRepository
 */
export function createMockEnrichissementRepository(): MockEnrichissementRepository {
  return {
    save: vi.fn(),
    findById: vi.fn(),
    findValidCache: vi.fn(),
  };
}

/**
 * Mock du ZonageOrchestratorService
 */
export function createMockZonageOrchestratorService(): MockZonageOrchestratorService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du AdemeSitesPolluesRepository
 */
export function createMockAdemeSitesPolluesRepository(): MockAdemeSitesPolluesRepository {
  return {
    isSiteReferencePollue: vi.fn(),
    findSitePlusProche: vi.fn(),
    count: vi.fn(),
  };
}

/**
 * Mock du EnrEnrichissementService
 */
export function createMockEnrEnrichissementService(): MockEnrEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du EnrCalculator
 */
export function createMockEnrCalculator(): MockEnrCalculator {
  return {
    evaluer: vi.fn().mockReturnValue(ZoneAccelerationEnr.NON),
  };
}

/**
 * Mock du PollutionDetectionService
 */
export function createMockPollutionDetectionService(): MockPollutionDetectionService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du SiteRepository
 */
export function createMockSiteRepository(): MockSiteRepository {
  return {
    save: vi.fn(),
    findValidCache: vi.fn(),
  };
}

/**
 * Mock du SiteGeometryService
 */
export function createMockSiteGeometryService(): MockSiteGeometryService {
  return {
    construireSite: vi.fn(),
  };
}

/**
 * Mock du ZonageAbcRepository
 */
export function createMockZonageAbcRepository(): MockZonageAbcRepository {
  return {
    findByCodeInsee: vi.fn(),
  };
}

/**
 * Mock du IcuRepository
 */
export function createMockIcuRepository(): MockIcuRepository {
  return {
    findZoneProche: vi.fn(),
    communeEstCouverte: vi.fn(),
  };
}

/**
 * Mock du IcuEnrichissementService
 */
export function createMockIcuEnrichissementService(): MockIcuEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du QpvRepository
 */
export function createMockQpvRepository(): MockQpvRepository {
  return {
    findQuartierContenant: vi.fn(),
  };
}

/**
 * Mock du QpvEnrichissementService
 */
export function createMockQpvEnrichissementService(): MockQpvEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du ZaeRepository
 */
export function createMockZaeRepository(): MockZaeRepository {
  return {
    estDansZae: vi.fn(),
  };
}

/**
 * Mock du ZaeEnrichissementService
 */
export function createMockZaeEnrichissementService(): MockZaeEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du ParcellesPersonnesMoralesRepository
 */
export function createMockParcellesPersonnesMoralesRepository(): MockParcellesPersonnesMoralesRepository {
  return {
    chercherCategories: vi.fn(),
  };
}

/**
 * Mock du ProprieteEnrichissementService
 */
export function createMockProprieteEnrichissementService(): MockProprieteEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}

/**
 * Mock du ZonesContrainteEnrRepository
 */
export function createMockZonesContrainteEnrRepository(): MockZonesContrainteEnrRepository {
  return {
    findStatutZoneContenant: vi.fn(),
  };
}

/**
 * Mock du SaturationReseauEnrEnrichissementService
 */
export function createMockSaturationReseauEnrEnrichissementService(): MockSaturationReseauEnrEnrichissementService {
  return {
    enrichir: vi.fn(),
  };
}
