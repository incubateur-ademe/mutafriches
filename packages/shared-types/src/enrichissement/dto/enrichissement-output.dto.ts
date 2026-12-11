import { Coordonnees, GeometrieParcelle } from "../..";
import { DiagnosticZonages } from "./diagnostic-zonages.dto";
import { RisqueRetraitGonflementArgile } from "../enums/risque-retrait-gonflement-argile.enum";
import { RisqueCavitesSouterraines } from "../enums/risque-cavites-souterraines.enum";
import { RisqueInondation } from "../enums/risque-inondation.enum";
import { ZonageReglementaire } from "../enums/zonage-reglementaire.enum";
import { ZonageEnvironnemental } from "../enums/zonage-environnemental.enum";
import { ZonagePatrimonial } from "../enums/zonage-patrimonial.enum";
import { ZoneAccelerationEnr } from "../enums/zone-acceleration-enr.enum";
import { TrameVerteEtBleue } from "../enums/trame-verte-bleue.enum";
import { ZonageAbcLogement } from "../enums/zonage-abc-logement.enum";
import { DistanceIte } from "../enums/distance-ite.enum";
import { IlotChaleurUrbain } from "../enums/ilot-chaleur-urbain.enum";
import { TypeProprietaire } from "../../evaluation/enums/type-proprietaire.enum";

export interface GeometrieParcelleIdentifiee {
  identifiant: string;
  geometrie: GeometrieParcelle;
}

/**
 * Résultat de l'enrichissement automatique des données de parcelle ou site
 * Contient uniquement les données extraites automatiquement depuis des sources externes
 */
export interface EnrichissementOutputDto {
  // Données d'identification
  identifiantParcelle: string;
  codeInsee: string;
  commune: string;
  coordonnees?: Coordonnees; // Centroïde du site (ou point d'entrée en mono-parcelle)
  geometrie?: GeometrieParcelle; // Polygone complet (union en multi-parcelle)

  // Données multi-parcelle (optionnelles, absentes en mono-parcelle)
  /** Identifiants de toutes les parcelles du site */
  identifiantsParcelles?: string[];
  /** Nombre de parcelles constituant le site */
  nombreParcelles?: number;
  /** Identifiant de la parcelle prédominante (plus grande surface) */
  parcellePredominante?: string;
  /** Commune prédominante (plus grande surface cumulée) */
  communePredominante?: string;
  /** Géométrie union du site (union de toutes les parcelles) */
  geometrieSite?: GeometrieParcelle;
  /** Géométrie de chaque parcelle trouvée au cadastre (contours sur la carte) */
  geometriesParcelles?: GeometrieParcelleIdentifiee[];

  // Données physiques du site
  surfaceSite: number;
  surfaceBati?: number;

  // Données de localisation et accessibilité
  siteEnCentreVille: boolean;
  /**
   * Distance en mètres par la route jusqu'à l'entrée d'autoroute / voie express la plus proche
   * (convertie en km à la frontière de l'algorithme). null = aucun accès dans 50 km.
   */
  distanceAutoroute: number | null;
  /** Distance en mètres. null = aucun arrêt trouvé dans le rayon de recherche (2km) */
  distanceTransportCommun: number | null;
  proximiteCommercesServices: boolean;
  /** Catégorie de distance à une Installation Terminale Embranchée fret (ITE) */
  distanceIte?: DistanceIte;
  /** Distance réelle en mètres à l'ITE la plus proche (si trouvée dans le rayon de recherche) */
  distanceIteMetres?: number;

  // Infrastructure
  /**
   * Distance en mètres (convertie en km à la frontière de l'algorithme).
   * `null` = recherche effectuée, aucune infrastructure trouvée dans les rayons Enedis
   * (5 km pour les postes, 500 m pour les lignes BT).
   */
  distanceRaccordementElectrique: number | null;
  /**
   * Distance en mètres au réseau de chaleur urbain le plus proche (seuil métier en mètres,
   * aucune conversion). `null` = recherche effectuée, aucune distance exploitable — soit
   * aucun réseau à proximité, soit un réseau connu dont France Chaleur Urbaine n'a pas le
   * tracé. Optionnel : les enrichissements antérieurs à v1.13 ne portent pas ce champ.
   */
  distanceReseauChaleur?: number | null;

  // Contexte urbain
  tauxLogementsVacants: number;

  // Risques et contraintes
  presenceRisquesTechnologiques: boolean;
  risqueRetraitGonflementArgile?: RisqueRetraitGonflementArgile;
  risqueCavitesSouterraines?: RisqueCavitesSouterraines;
  risqueInondation?: RisqueInondation;

  // Pollution - site signalé par ADEME, SIS, ICPE ou CASIAS (pré-sélection, non noté)
  siteReferencePollue: boolean;

  /**
   * Type de propriétaire présumé d'après le fichier DGFiP des personnes morales
   * (pré-sélection, non noté). `null` si une parcelle du site n'a aucune personne morale
   * propriétaire connue, absent si le référentiel est indisponible (ADR-0063).
   */
  typeProprietairePresume?: TypeProprietaire | null;

  // Zonages réglementaires
  zonageReglementaire?: ZonageReglementaire;
  zonageEnvironnemental?: ZonageEnvironnemental;
  zonagePatrimonial?: ZonagePatrimonial;
  trameVerteEtBleue?: TrameVerteEtBleue;

  // Zonage ABC logement (tension du marché)
  /** null = commune absente du référentiel ABC (recherche effectuée, aucun résultat) */
  zonageAbcLogement?: ZonageAbcLogement | null;

  // Quartier prioritaire de la politique de la ville (ADR-0039)
  /**
   * `true` si le centroïde du site tombe dans un périmètre QPV, `false` si la recherche
   * spatiale a abouti hors de tout périmètre. Jamais `null` : pour un booléen, `false` porte
   * déjà la sémantique « recherche effectuée, site non concerné ». `undefined` = référentiel
   * illisible ou enrichissement antérieur à v1.14.
   */
  siteEnQpv?: boolean;

  // Saturation du réseau électrique pour les projets EnR (ADR-0046)
  /**
   * `true` si le site est dans une zone de poste source saturée (carte Enedis/RTE), `false`
   * dans une zone raccordable, EN_TENSION comprise. `undefined` = hors périmètre Enedis
   * (régie locale), référentiel illisible ou enrichissement antérieur à v1.15.
   */
  saturationReseauEnr?: boolean;

  // Zone d'activité économique (ADR-0049)
  /**
   * `true` si le centroïde du site tombe dans une zone d'activité économique (Cerema, Fusac),
   * `false` si la recherche spatiale a abouti hors de toute zone. `undefined` = référentiel
   * illisible ou enrichissement antérieur à v1.18.
   */
  siteEnZae?: boolean;

  // Îlot de chaleur urbain — donnée informative, hors algorithme (ADR-0034)
  /** undefined = enrichissement en échec ; NON_COUVERT = site hors périmètre d'étude */
  ilotChaleurUrbain?: IlotChaleurUrbain;
  /** Intensité maximale absolue de l'ICU en °C. null = site hors périmètre d'étude */
  intensiteIlotChaleurC?: number | null;

  // Métadonnées
  sourcesUtilisees: string[];
  champsManquants: string[];
  sourcesEchouees: string[];

  // Energies renouvelables
  /** Zones d'Acceleration des Energies Renouvelables */
  zaer?: ZaerEnrichissement;
  /** Critère calculé pour l'algorithme : zone d'accélération ENR */
  zoneAccelerationEnr?: ZoneAccelerationEnr;

  // Diagnostic zonages (dev/staging uniquement, absent en production)
  /** Données brutes des APIs de zonage pour le panneau de diagnostic */
  diagnosticZonages?: DiagnosticZonages;

  // TODO a supprimer Données Géorisques
  risquesGeorisques?: any;
}

/**
 * Resultat de l'enrichissement ZAER pour un site
 */
export interface ZaerEnrichissement {
  /** Le site intersecte au moins une zone d'accélération (hors zones d'interdiction) */
  enZoneZaer: boolean;
  /** Le site intersecte une zone d'interdiction APER (toutes EnR sauf toiture, couche OFB) */
  enZoneExclusion: boolean;
  /** Nombre de zones d'acceleration intersectees */
  nombreZones: number;
  /** Filieres ENR uniques presentes (ex: ["SOLAIRE_PV", "EOLIEN"]) */
  filieres: string[];
  /** Detail par zone intersectee */
  zones: ZaerDetail[];
}

/**
 * Detail d'une zone ZAER intersectee
 */
export interface ZaerDetail {
  nom: string | null;
  filiere: string;
  detailFiliere: string | null;
}
