import { useCallback } from "react";
import {
  TypeEvenement,
  EvenementInputDto,
  ContexteEvenement,
  UsageType,
  UsageResultat,
  CanalIntegrateur,
} from "@mutafriches/shared-types";
import { useIframe, useIsIframeMode } from "../iframe/useIframe";
import { evenementsService } from "../services/api/api.evenements.service";
import { STORAGE_KEYS } from "../config/storage-keys.config";
import { lireCampagne } from "../utils/campagne.utils";

/**
 * @param options.integrateurOverride force la valeur `integrateur` des événements (ex :
 *   `partenaire:<slug>` sur les pages partenaires, où le contexte iframe est absent).
 */
export function useEventTracking(options?: { integrateurOverride?: string }) {
  const isIframeMode = useIsIframeMode();
  const { integrator } = useIframe();
  const integrateurEffectif = options?.integrateurOverride || integrator || undefined;

  // Capture source et ref depuis l'URL ou le sessionStorage
  const captureSourceRef = useCallback(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const sourceParam = urlParams.get("source");
    // En iframe, la campagne reste celle de l'intégrateur : pas de repli sur `mtm_campaign`
    const refParam = isIframeMode ? urlParams.get("ref") : lireCampagne(urlParams);

    // Stocker en sessionStorage si présent dans l'URL
    if (sourceParam) sessionStorage.setItem(STORAGE_KEYS.SOURCE, sourceParam);
    if (refParam) sessionStorage.setItem(STORAGE_KEYS.REF, refParam);

    // Récupérer depuis sessionStorage
    const source = sessionStorage.getItem(STORAGE_KEYS.SOURCE);
    const ref = sessionStorage.getItem(STORAGE_KEYS.REF);

    return { source, ref };
  }, [isIframeMode]);

  // Fonction pour suivre les événements avec source et ref capturés
  const track = useCallback(
    async (
      typeEvenement: TypeEvenement,
      data?: Omit<EvenementInputDto, "typeEvenement" | "sessionId">,
    ) => {
      const { source, ref } = captureSourceRef();

      await evenementsService.enregistrerEvenement(
        {
          typeEvenement,
          evaluationId: data?.evaluationId,
          identifiantCadastral: data?.identifiantCadastral,
          donnees: {
            ...data?.donnees,
            page: window.location.pathname, // Ajouter la page courante aux données
          },
          sourceCampagne: source || undefined,
          ref: ref || undefined,
        },
        {
          isIframe: isIframeMode,
          integrator: integrateurEffectif,
        },
      );
    },
    [isIframeMode, integrateurEffectif, captureSourceRef],
  );

  const trackFeedback = useCallback(
    (evaluationId: string, pertinent: boolean, commentaire?: string) => {
      return track(TypeEvenement.FEEDBACK_PERTINENCE_CLASSEMENT, {
        evaluationId,
        donnees: { pertinent, commentaire },
      });
    },
    [track],
  );

  const trackInteretMultiParcelles = useCallback(
    (contexte?: ContexteEvenement) => {
      return track(TypeEvenement.INTERET_MULTI_PARCELLES, {
        donnees: { contexte },
      });
    },
    [track],
  );

  const trackInteretMiseEnRelation = useCallback(
    (evaluationId: string, usageConcerne?: UsageType) => {
      return track(TypeEvenement.INTERET_MISE_EN_RELATION, {
        evaluationId,
        donnees: { usageConcerne },
      });
    },
    [track],
  );

  const trackExporterResultats = useCallback(
    (evaluationId: string, format?: "pdf" | "json") => {
      return track(TypeEvenement.INTERET_EXPORT_RESULTATS, {
        evaluationId,
        donnees: { format },
      });
    },
    [track],
  );

  const trackOuvertureModaleMultisites = useCallback(
    (evaluationId?: string) => {
      return track(TypeEvenement.OUVERTURE_MODALE_MULTISITES, { evaluationId });
    },
    [track],
  );

  const trackOuvertureRecapSite = useCallback(
    (evaluationId?: string) => {
      return track(TypeEvenement.OUVERTURE_RECAP_SITE, { evaluationId });
    },
    [track],
  );

  const trackOuvertureDetailUsage = useCallback(
    (result: UsageResultat, evaluationId?: string) => {
      return track(TypeEvenement.OUVERTURE_DETAIL_USAGE, {
        evaluationId,
        donnees: {
          usageConcerne: result.usage,
          rang: result.rang,
          indiceMutabilite: result.indiceMutabilite,
        },
      });
    },
    [track],
  );

  const trackEvaluationTerminee = useCallback(
    (evaluationId: string, identifiantCadastral?: string) => {
      return track(TypeEvenement.EVALUATION_TERMINEE, {
        evaluationId,
        identifiantCadastral,
      });
    },
    [track],
  );

  const trackParcelleAjoutee = useCallback(
    (nombreParcelles: number, surfaceTotaleM2: number) => {
      return track(TypeEvenement.PARCELLE_AJOUTEE, {
        donnees: { nombreParcelles, surfaceTotaleM2 },
      });
    },
    [track],
  );

  const trackParcelleSupprimee = useCallback(
    (nombreParcelles: number, surfaceTotaleM2: number) => {
      return track(TypeEvenement.PARCELLE_SUPPRIMEE, {
        donnees: { nombreParcelles, surfaceTotaleM2 },
      });
    },
    [track],
  );

  const trackJaugeDepassee = useCallback(
    (nombreParcelles: number, surfaceTotaleM2: number) => {
      return track(TypeEvenement.JAUGE_DEPASSEE, {
        donnees: { nombreParcelles, surfaceTotaleM2 },
      });
    },
    [track],
  );

  const trackPartagePartenaire = useCallback(
    (partenaireSlug: string) => {
      return track(TypeEvenement.PARTAGE_PAGE_PARTENAIRE, {
        donnees: { partenaireSlug },
      });
    },
    [track],
  );

  const trackExportSitesPartenaire = useCallback(
    (partenaireSlug: string, format: string) => {
      return track(TypeEvenement.EXPORT_SITES_PARTENAIRE, {
        donnees: { partenaireSlug, format },
      });
    },
    [track],
  );

  const trackConsultationComprendreAnalyses = useCallback(() => {
    return track(TypeEvenement.CONSULTATION_COMPRENDRE_ANALYSES);
  }, [track]);

  const trackOngletComprendreAnalyses = useCallback(
    (onglet: string) => {
      return track(TypeEvenement.CONSULTATION_ONGLET_COMPRENDRE_ANALYSES, {
        donnees: { onglet },
      });
    },
    [track],
  );

  const trackClicLienSourceCritere = useCallback(
    (critere: string, source: string) => {
      return track(TypeEvenement.CLIC_LIEN_SOURCE_CRITERE, {
        donnees: { critere, source },
      });
    },
    [track],
  );

  // Le canal seul : le nom de la structure ne doit jamais rejoindre l'identifiant visiteur
  const trackDeclarationIntegrateur = useCallback(
    (canal: CanalIntegrateur, dejaDeclare: boolean) => {
      return track(TypeEvenement.DECLARATION_INTEGRATEUR, {
        donnees: { canal, dejaDeclare },
      });
    },
    [track],
  );

  return {
    track,
    trackDeclarationIntegrateur,
    trackConsultationComprendreAnalyses,
    trackOngletComprendreAnalyses,
    trackClicLienSourceCritere,
    trackFeedback,
    trackInteretMultiParcelles,
    trackInteretMiseEnRelation,
    trackExporterResultats,
    trackOuvertureModaleMultisites,
    trackOuvertureRecapSite,
    trackOuvertureDetailUsage,
    trackEvaluationTerminee,
    trackParcelleAjoutee,
    trackParcelleSupprimee,
    trackJaugeDepassee,
    trackPartagePartenaire,
    trackExportSitesPartenaire,
  };
}
