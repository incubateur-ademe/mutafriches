/**
 * Statut d'une route d'API externe à un instant donné, mesuré par une sonde HTTP.
 *
 * - "up"        : l'API a répondu rapidement (< 2 s)
 * - "slow"      : l'API a répondu mais lentement (≥ 2 s)
 * - "down"      : timeout, erreur réseau, code HTTP d'erreur (4xx / 5xx) ou réponse 2xx dont
 *   le corps n'a pas la forme attendue par l'adapter
 * - "non-teste" : API déclarée au registre mais absente du dernier snapshot, donc jamais
 *   mesurée — typiquement une source ajoutée depuis le dernier cycle de health-check
 */
export type ApiHealthStatus = "up" | "slow" | "down" | "non-teste";

/**
 * Résultat de monitoring pour une route d'API externe appelée par un adapter d'enrichissement.
 */
export interface ApiHealthItem {
  /** Identifiant stable pour l'UI (ex: "georisques-rga") */
  key: string;
  /** Libellé affiché (ex: "GéoRisques — RGA") */
  name: string;
  /** Catégorie pour le regroupement visuel (ex: "Risques") */
  category: string;
  /** Description courte de ce que l'API fournit */
  description: string;
  /** URL publique de documentation / portail data.gouv */
  docUrl: string;
  /** Chemin relatif au repo du fichier de l'adapter (pour lien GitHub) */
  adapterFile: string;
  /** URL de base de l'API */
  baseUrl: string;
  /** URL exacte utilisée pour le health-check */
  healthCheckUrl: string;
  /** Statut résultant du check */
  status: ApiHealthStatus;
  /** Code HTTP reçu (null si timeout ou erreur réseau) */
  httpStatus: number | null;
  /** Temps de réponse en millisecondes (null si échec total) */
  responseTimeMs: number | null;
  /** Message d'erreur synthétique (null si OK) */
  error: string | null;
}

/**
 * Lecture du taux d'échec d'une source sur les enrichissements réels de la fenêtre.
 *
 * - "normal"             : taux d'échec sous le seuil
 * - "en-echec"           : taux d'échec au seuil ou au-delà, sur un volume suffisant
 * - "volume-insuffisant" : trop peu d'appels pour conclure
 */
export type StatutEchecsSource = "normal" | "en-echec" | "volume-insuffisant";

export interface EchecsSourceItem {
  /** Nom de la source tel qu'écrit dans `enrichissements.sources_echouees` */
  source: string;
  /** Enrichissements réels (hors cache) qui ont appelé la source */
  appels: number;
  /** Parmi eux, ceux où la source a échoué */
  echecs: number;
  /** echecs / appels, entre 0 et 1 */
  tauxEchec: number;
  statut: StatutEchecsSource;
}

/** Taux d'échec réel par source, mesuré sur les enrichissements journalisés (ADR-0063) */
export interface EchecsReels {
  fenetreHeures: number;
  seuilTauxEchec: number;
  plancherAppels: number;
  sources: EchecsSourceItem[];
}

/**
 * Snapshot complet d'un cycle de health-check, stocké dans
 * `api_health_snapshots.data` et retourné par GET /api/donnees-externes/apis.
 */
export interface ApiMonitoringSnapshot {
  /** Date d'exécution du cycle (ISO8601, null si aucun check n'a encore été fait) */
  checkedAt: string | null;
  /** Résultat par API */
  apis: ApiHealthItem[];
  /** Comptage agrégé par statut */
  summary: {
    up: number;
    slow: number;
    down: number;
    /** APIs du registre jamais mesurées (ajoutées depuis le dernier cycle) */
    nonTeste: number;
  };
  /** Absent d'un snapshot antérieur à la mesure, null si la lecture a échoué */
  echecsReels?: EchecsReels | null;
}
