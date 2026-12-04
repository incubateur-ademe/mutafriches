/**
 * Types spécifiques pour l'API ICPE (Installations Classées pour la Protection de l'Environnement)
 */

/**
 * Rubrique d'une installation classée
 */
export interface IcpeRubrique {
  numeroRubrique: string;
  nature: string;
  alinea: string;
  regimeAutoriseAlinea: string;
  quantiteTotale: string;
  unite: string;
  dateMotif: string; // Format: YYYY-MM-DD
}

/**
 * Fichier associé à une inspection ou un document
 */
export interface IcpeFichier {
  identifiantFichier: string;
  nomFichier: string;
  typeFichier: string;
  dateFichier: string; // Format ISO 8601
  urlFichier: string;
}

/**
 * Inspection d'une installation classée
 */
export interface IcpeInspection {
  dateInspection: string; // Format ISO 8601
  fichierInspection: IcpeFichier;
}

/**
 * Données brutes d'une installation classée depuis l'API GeoRisques
 */
export interface IcpeApiData {
  raisonSociale: string;
  adresse1: string;
  adresse2: string;
  adresse3: string;
  codePostal: string;
  codeInsee: string;
  commune: string;
  codeNaf: string;
  longitude: number;
  latitude: number;
  bovins: boolean;
  porcs: boolean;
  volailles: boolean;
  carriere: boolean;
  eolienne: boolean;
  industrie: boolean;
  prioriteNationale: boolean;
  // « Seveso seuil haut », « Seveso seuil bas », « Non Seveso » ou null
  statutSeveso: string | null;
  ied: boolean;
  // « En exploitation avec titre », « En fin d'exploitation »… null hors autorisation/enregistrement
  etatActivite: string | null;
  codeAIOT: string;
  siret: string;
  coordonneeXAIOT: number;
  coordonneeYAIOT: number;
  systemeCoordonneesAIOT: string;
  serviceAIOT: string;
  // « Autorisation », « Enregistrement », « Autres régimes » ou « Non ICPE »
  regime: string | null;
  rubriques: IcpeRubrique[];
  inspections: IcpeInspection[];
  documentsHorsInspection: IcpeFichier[];
  date_maj: string; // Format ISO 8601
}

/**
 * Réponse brute de l'API GeoRisques ICPE
 */
export interface IcpeApiResponse {
  results: number;
  page: number;
  total_pages: number;
  data: IcpeApiData[];
  response_code: number;
  message: string;
  next: string | null;
  previous: string | null;
}

/**
 * Distance en mètres à l'installation la plus proche, par catégorie retenue par la règle
 * ICPE (ADR-0059). Seules les installations soumises à autorisation ou enregistrement y
 * figurent ; une catégorie absente = aucune installation de ce type dans le rayon de recherche.
 */
export interface DistancesIcpeParCategorie {
  enExploitation?: number;
  fermee?: number;
  etatNonRenseigne?: number;
}

/**
 * Résumé d'une installation classée (pour affichage simplifié)
 */
export interface IcpeSummary {
  codeAIOT: string;
  raisonSociale: string;
  adresseComplete: string;
  commune: string;
  codePostal: string;
  regime: string | null;
  statutSeveso: string | null;
  etatActivite: string | null;
  prioriteNationale: boolean;
  ied: boolean;
  coordonnees: {
    latitude: number;
    longitude: number;
  };
  distance?: number; // Distance en mètres (si recherche par rayon)
  nombreInspections: number;
  derniereInspection?: string; // Format ISO 8601
  dateMaj: string;
}

/**
 * Résultat ICPE normalisé pour Mutafriches
 */
export interface IcpeResultNormalized {
  presenceIcpe: boolean;
  nombreIcpe: number;
  icpeProches: IcpeSummary[];
  presenceSeveso: boolean;
  nombreSeveso: number;
  presencePrioriteNationale: boolean;
  plusProche?: IcpeSummary; // Fiche la plus proche, tous régimes confondus
  distancePlusProche?: number; // Distance en mètres
  distancesParCategorie?: DistancesIcpeParCategorie; // Recherche par coordonnées uniquement
  source: string;
  dateRecuperation: string;
}
/**
 * Paramètres de recherche ICPE par code INSEE
 */
export interface IcpeSearchByInseeParams {
  codeInsee: string;
  pageSize?: number;
}

/**
 * Paramètres de recherche ICPE par coordonnées
 */
export interface IcpeSearchByLatLonParams {
  latitude: number;
  longitude: number;
  rayon?: number; // en mètres (max 10000, défaut 1000)
  pageSize?: number;
}
