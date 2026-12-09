/**
 * Types de l'API GeoRisques PPR (plans de prévention des risques).
 * Une route par famille : /gaspar/pprn (naturels), /gaspar/pprt (technologiques), /gaspar/pprm (miniers).
 */

export const PPR_FAMILLES = ["naturel", "technologique", "minier"] as const;
export type PprFamille = (typeof PPR_FAMILLES)[number];

/**
 * Zone réglementaire d'un PPR. En recherche par point, seules les zones contenant le point sont renvoyées.
 */
export interface PprTypeReglement {
  code: string;
  libelle: string; // Prescriptions, Interdiction, Interdiction stricte...
  nom: string;
  codeZone: string;
}

export interface PprZonageReglementaire {
  zoneRegExists: boolean;
  listTypeReg?: PprTypeReglement[] | null;
}

/**
 * Procédure PPR telle que renvoyée par les trois routes (même schéma)
 */
export interface PprItem {
  idGaspar: string;
  libPpr: string;
  modeleProcedure: string; // PPRN-I, PPRN-Multi, PPRN-Mvt, PPRT, PPRM...
  libBassinRisques?: string | null;
  etatRevision?: boolean;
  supExists?: boolean;
  zonageReglementaire?: PprZonageReglementaire | null;
  dateModification?: string | null;
  listePprRevises?: string[];
}

/**
 * Réponse paginée des routes /gaspar/ppr{n,t,m}
 */
export interface PprApiResponse {
  totalElements: number;
  totalPages: number;
  pageNumber: number;
  pageSize: number;
  content: PprItem[];
}

export interface PprZoneNormalisee {
  code: string;
  libelle: string;
  nom: string;
}

export interface PprNormalized {
  idGaspar: string;
  nom: string;
  famille: PprFamille;
  modeleProcedure: string;
  concerneInondation: boolean;
  enRevision: boolean;
  zonesReglementaires: PprZoneNormalisee[];
  dateModification: string | null;
}

/**
 * Résultat PPR normalisé pour Mutafriches
 */
export interface PprResultNormalized {
  exposition: boolean; // true si le point est dans le zonage d'au moins un PPR
  expositionInondation: boolean; // true si l'un de ces PPR couvre l'inondation
  nombrePpr: number;
  ppr: PprNormalized[];
  modelesProcedure: string[];
  source: string;
  dateRecuperation: string;
}

export interface PprSearchParams {
  latitude: number;
  longitude: number;
  // Par défaut, les trois familles
  familles?: readonly PprFamille[];
}

// Modèles de procédure couvrant l'inondation : inondation, littoral (submersion marine) et multirisque.
// Sur un échantillon de 24 PPRN-Multi et 5 PPRN-L, tous portaient l'aléa GASPAR 11 « Inondation » (ADR-0060).
export const PPR_MODELES_INONDATION: readonly string[] = ["PPRN-I", "PPRN-L", "PPRN-Multi"];
