import { TypeEvenement, ContexteEvenement } from "../enums";
import { UsageType } from "../../evaluation/enums";
import { CanalIntegrateur } from "../../integration/declaration-integrateur";

/**
 * Structure typee du champ donnees des evenements
 */
export interface EvenementDonnees {
  /** Page courante (pathname), doit commencer par / */
  page?: string;
  /** Contexte de declenchement de l'evenement */
  contexte?: ContexteEvenement | string;
  /** Feedback: l'utilisateur trouve le resultat pertinent */
  pertinent?: boolean;
  /** Feedback: commentaire libre */
  commentaire?: string;
  /** Usage concerne pour les interets */
  usageConcerne?: UsageType | string;
  /** Rang de l'usage (1 = meilleur) au moment de l'evenement */
  rang?: number;
  /** Indice de mutabilite (0-100) de l'usage au moment de l'evenement */
  indiceMutabilite?: number;
  /** Nombre de champs saisis dans les donnees complementaires */
  nombreChampsSaisis?: number;
  /** Nombre de parcelles dans la sélection au moment de l'événement */
  nombreParcelles?: number;
  /** Surface cumulée du site en m² au moment de l'événement */
  surfaceTotaleM2?: number;
  /** Slug du partenaire concerné (ex: page partenaire partagée) */
  partenaireSlug?: string;
  /** Format d'export choisi (ex: "pdf", "json") */
  format?: string;
  /** Onglet consulté (ex : page « Comprendre les analyses ») */
  onglet?: string;
  /** Clé du critère concerné (ex : lien de documentation d'une source) */
  critere?: string;
  /** Nom de la source de données concernée */
  source?: string;
  /** Canal d'une déclaration d'utilisation (jamais le nom de la structure) */
  canal?: CanalIntegrateur | string;
  /** Déclaration d'un domaine déjà connu pour ce canal : rien n'a été créé */
  dejaDeclare?: boolean;
}

export interface EvenementInputDto {
  typeEvenement: TypeEvenement;
  evaluationId?: string;
  identifiantCadastral?: string;
  donnees?: EvenementDonnees;
  sessionId?: string;
  /** Identifiant visiteur anonyme persistant (localStorage), stable entre visites */
  visitorId?: string;
  sourceCampagne?: string;
  ref?: string;
  integrateur?: string;
}

export interface FeedbackPertinenceDto extends EvenementInputDto {
  typeEvenement: TypeEvenement.FEEDBACK_PERTINENCE_CLASSEMENT;
  donnees: {
    pertinent: boolean;
    commentaire?: string;
  };
}

export interface InteretMultiParcellesDto extends EvenementInputDto {
  typeEvenement: TypeEvenement.INTERET_MULTI_PARCELLES;
  donnees?: {
    contexte?: ContexteEvenement | string;
  };
}

export interface InteretMiseEnRelationDto extends EvenementInputDto {
  typeEvenement: TypeEvenement.INTERET_MISE_EN_RELATION;
  donnees?: {
    usageConcerne?: UsageType | string;
    contexte?: ContexteEvenement | string;
  };
}

export interface InteretExportResultatsDto extends EvenementInputDto {
  typeEvenement: TypeEvenement.INTERET_EXPORT_RESULTATS;
  donnees?: {
    usageConcerne?: UsageType | string;
    contexte?: ContexteEvenement | string;
  };
}
