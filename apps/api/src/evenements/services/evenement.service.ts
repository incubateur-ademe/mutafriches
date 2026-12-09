import { Injectable } from "@nestjs/common";
import {
  EvenementInputDto,
  EvenementOutputDto,
  EvenementDonnees,
  ModeUtilisation,
  ContexteEvenement,
  UsageType,
  CanalIntegrateur,
} from "@mutafriches/shared-types";
import { EvenementUtilisateur } from "../entities/evenement.entity";
import { EvenementRepository } from "../repositories/evenement.repository";

/** Regex pour valider les pages (pathname) */
const PAGE_REGEX = /^\/[a-z0-9\-/]*$/i;

@Injectable()
export class EvenementService {
  constructor(private readonly evenementRepository: EvenementRepository) {}

  async enregistrerEvenement(
    input: EvenementInputDto,
    metadata?: {
      modeUtilisation?: ModeUtilisation;
      integrateur?: string;
      userAgent?: string;
      ref?: string;
    },
  ): Promise<EvenementOutputDto> {
    const evenement = new EvenementUtilisateur({
      id: this.genererIdEvenement(),
      typeEvenement: input.typeEvenement,
      evaluationId: this.sanitizeString(input.evaluationId),
      identifiantCadastral: this.sanitizeString(input.identifiantCadastral),
      donnees: this.sanitizeDonnees(input.donnees),
      dateCreation: new Date(),
      sourceCampagne: this.sanitizeString(input.sourceCampagne),
      modeUtilisation: metadata?.modeUtilisation,
      ref: this.sanitizeString(metadata?.ref),
      integrateur: this.sanitizeString(metadata?.integrateur),
      userAgent: this.sanitizeUserAgent(metadata?.userAgent),
      sessionId: this.sanitizeString(input.sessionId),
      visitorId: this.sanitizeString(input.visitorId),
    });

    await this.evenementRepository.enregistrerEvenement(evenement);

    return {
      id: evenement.id,
      typeEvenement: evenement.typeEvenement,
      dateCreation: evenement.dateCreation.toISOString(),
      success: true,
    };
  }

  private genererIdEvenement(): string {
    return `evt-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  }

  /**
   * Nettoie une chaîne de caractères des caractères dangereux
   */
  private sanitizeString(value: string | undefined): string | undefined {
    if (!value) return undefined;

    // Répété jusqu'à stabilité : une seule passe laisse « javajavascript:script: » intact
    let nettoye = value.replace(/[<>"'`]/g, "");
    let precedent: string;
    do {
      precedent = nettoye;
      nettoye = nettoye.replace(/(?:javascript|data|vbscript):/gi, "").replace(/on\w+=/gi, "");
    } while (nettoye !== precedent);

    return nettoye.substring(0, 255).trim();
  }

  /**
   * Nettoie le User-Agent (plus permissif)
   */
  private sanitizeUserAgent(userAgent: string | undefined): string | undefined {
    if (!userAgent) return undefined;

    return userAgent
      .replace(/[<>"'`]/g, "")
      .substring(0, 500)
      .trim();
  }

  /**
   * Valide et nettoie le contenu du champ donnees
   * Applique des contraintes strictes sur chaque champ
   */
  private sanitizeDonnees(donnees: EvenementDonnees | undefined): EvenementDonnees | undefined {
    if (!donnees) return undefined;

    const sanitized: EvenementDonnees = {};

    // page: doit etre un pathname valide commencant par /
    if (donnees.page !== undefined) {
      const page = String(donnees.page).substring(0, 100);
      if (PAGE_REGEX.test(page)) {
        sanitized.page = page;
      }
      // Si invalide, on ignore silencieusement
    }

    // contexte: doit etre une valeur de l'enum ContexteEvenement
    if (donnees.contexte !== undefined) {
      const contexteValues = Object.values(ContexteEvenement) as string[];
      if (contexteValues.includes(String(donnees.contexte))) {
        sanitized.contexte = donnees.contexte as ContexteEvenement;
      }
      // Si invalide, on ignore silencieusement
    }

    // pertinent: doit etre un boolean
    if (donnees.pertinent !== undefined && typeof donnees.pertinent === "boolean") {
      sanitized.pertinent = donnees.pertinent;
    }

    // commentaire: string sanitisee pour supprimer tout markup HTML potentiel
    if (donnees.commentaire !== undefined && typeof donnees.commentaire === "string") {
      let commentaire = String(donnees.commentaire).substring(0, 500);

      // Supprimer explicitement tous les caracteres de markup HTML de base
      commentaire = commentaire.replace(/[<>]/g, "");

      sanitized.commentaire = commentaire.trim();
    }

    // usageConcerne: doit etre une valeur de l'enum UsageType
    if (donnees.usageConcerne !== undefined) {
      const usageValues = Object.values(UsageType) as string[];
      if (usageValues.includes(String(donnees.usageConcerne))) {
        sanitized.usageConcerne = donnees.usageConcerne as UsageType;
      }
      // Si invalide, on ignore silencieusement
    }

    // nombreChampsSaisis: doit etre un entier entre 0 et 100
    if (
      donnees.nombreChampsSaisis !== undefined &&
      typeof donnees.nombreChampsSaisis === "number"
    ) {
      sanitized.nombreChampsSaisis = Math.max(
        0,
        Math.min(100, Math.floor(donnees.nombreChampsSaisis)),
      );
    }

    // nombreParcelles: doit etre un entier entre 0 et 50
    if (donnees.nombreParcelles !== undefined && typeof donnees.nombreParcelles === "number") {
      sanitized.nombreParcelles = Math.max(0, Math.min(50, Math.floor(donnees.nombreParcelles)));
    }

    // surfaceTotaleM2: doit etre un nombre entre 0 et 1 000 000
    if (donnees.surfaceTotaleM2 !== undefined && typeof donnees.surfaceTotaleM2 === "number") {
      sanitized.surfaceTotaleM2 = Math.max(0, Math.min(1_000_000, donnees.surfaceTotaleM2));
    }

    // partenaireSlug: slug court (minuscules, chiffres, tirets)
    if (donnees.partenaireSlug !== undefined && typeof donnees.partenaireSlug === "string") {
      const slug = donnees.partenaireSlug.substring(0, 50);
      if (/^[a-z0-9-]+$/.test(slug)) {
        sanitized.partenaireSlug = slug;
      }
      // Si invalide, on ignore silencieusement
    }

    // format: format d'export (liste blanche courte)
    if (donnees.format !== undefined && typeof donnees.format === "string") {
      if (["pdf", "json"].includes(donnees.format)) {
        sanitized.format = donnees.format;
      }
      // Si invalide, on ignore silencieusement
    }

    // onglet: identifiant court (minuscules, chiffres, tirets)
    if (typeof donnees.onglet === "string" && /^[a-z0-9-]{1,30}$/.test(donnees.onglet)) {
      sanitized.onglet = donnees.onglet;
    }

    // critere: clé technique d'un critère (camelCase)
    if (typeof donnees.critere === "string" && /^[A-Za-z]{1,60}$/.test(donnees.critere)) {
      sanitized.critere = donnees.critere;
    }

    // source: nom d'une source de données (lettres, chiffres, ponctuation courante)
    if (
      typeof donnees.source === "string" &&
      /^[\p{L}\p{N} '’.,()-]{1,100}$/u.test(donnees.source)
    ) {
      sanitized.source = donnees.source;
    }

    // canal: canal d'une déclaration d'utilisation
    if ((Object.values(CanalIntegrateur) as string[]).includes(String(donnees.canal))) {
      sanitized.canal = donnees.canal as CanalIntegrateur;
    }

    // dejaDeclare: doit être un booléen
    if (typeof donnees.dejaDeclare === "boolean") {
      sanitized.dejaDeclare = donnees.dejaDeclare;
    }

    return Object.keys(sanitized).length > 0 ? sanitized : undefined;
  }
}
