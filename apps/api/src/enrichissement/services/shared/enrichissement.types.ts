/**
 * Types communs pour tous les sous-domaines d'enrichissement
 */

/**
 * Résultat standard d'un enrichissement
 */
export interface EnrichmentResult {
  success: boolean;
  sourcesUtilisees: string[];
  sourcesEchouees: string[];
  champsManquants?: string[];
}

// Réglages de test, acceptés hors production uniquement (ADR-0059)
export interface OptionsEnrichissement {
  /** Rayon de la règle ICPE en mètres ; absent = RAYON_ICPE_DEFAUT_METRES */
  rayonIcpeMetres?: number;
}

/**
 * Contexte d'enrichissement partagé
 */
export interface EnrichmentContext {
  identifiantParcelle: string;
  coordonnees?: {
    latitude: number;
    longitude: number;
  };
  codeInsee?: string;
  commune?: string;
}
