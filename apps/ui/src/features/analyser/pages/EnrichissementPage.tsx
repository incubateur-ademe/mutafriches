import React, { useEffect, useState, useRef, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ROUTES } from "../../../shared/config/routes.config";
import { Layout } from "../../../shared/components/layout/Layout";
import { ErrorAlert } from "../../../shared/components/common/ErrorAlert";
import { useFormContext } from "../../../shared/form/useFormContext";
import { enrichissementService } from "../../../shared/services/api/api.enrichissement.service";
import { TypeEvenement } from "@mutafriches/shared-types";
import { useEventTracking } from "../../../shared/hooks/useEventTracking";
import { EnrichmentLoadingCallout } from "../components/EnrichmentLoadingCallout";
import { transformEnrichmentToUiData } from "../utils/enrichissment.mapper";

const MIN_LOADING_TIME = 3000; // 3 secondes minimum

interface LocationState {
  /** Rétro-compatible : identifiant unique (ancien format) */
  identifiant?: string;
  /** Nouveau format : tableau d'identifiants */
  identifiants?: string[];
}

export const EnrichissementPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { setEnrichmentData, setCurrentStep } = useFormContext();
  const { track } = useEventTracking();

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tentative, setTentative] = useState(0);
  const derniereTentativeLancee = useRef<number | null>(null);

  const locationState = location.state as LocationState | null;

  // Normaliser : accepter les deux formats (identifiants[] ou identifiant string)
  const identifiantsKey = (
    locationState?.identifiants ?? (locationState?.identifiant ? [locationState.identifiant] : [])
  ).join(",");
  const identifiants = useMemo(
    () => (identifiantsKey ? identifiantsKey.split(",") : []),
    [identifiantsKey],
  );

  useEffect(() => {
    setCurrentStep(1);
  }, [setCurrentStep]);

  useEffect(() => {
    if (identifiants.length === 0) {
      navigate(ROUTES.ANALYSER);
      return;
    }

    // Un seul appel par tentative (StrictMode React rejoue l'effet)
    if (derniereTentativeLancee.current === tentative) {
      return;
    }
    derniereTentativeLancee.current = tentative;

    const enrichirSite = async () => {
      setIsLoading(true);
      setError(null);

      const startTime = Date.now();

      try {
        const enrichmentResult = await enrichissementService.enrichirSite(identifiants);
        const uiData = transformEnrichmentToUiData(enrichmentResult);

        // Calculer le temps écoulé
        const elapsedTime = Date.now() - startTime;
        const remainingTime = Math.max(0, MIN_LOADING_TIME - elapsedTime);

        // Attendre le temps restant pour atteindre 3 secondes minimum
        await new Promise((resolve) => setTimeout(resolve, remainingTime));

        setEnrichmentData(enrichmentResult, uiData, identifiantsKey);

        // Identifiant cadastral valide (<= 20 car.) : parcelle prédominante ou 1re parcelle.
        // identifiantsKey est la liste jointe, invalide en multi (colonne DTO varchar(20)).
        await track(TypeEvenement.ENRICHISSEMENT_TERMINE, {
          identifiantCadastral: enrichmentResult.parcellePredominante ?? identifiants[0],
          donnees: {
            nombreParcelles: identifiants.length,
          },
        });

        // Naviguer vers la première étape de qualification
        navigate(ROUTES.QUALIFICATION_SITE);
      } catch (err) {
        // Même en cas d'erreur, respecter le temps minimum
        const elapsedTime = Date.now() - startTime;
        const remainingTime = Math.max(0, MIN_LOADING_TIME - elapsedTime);
        await new Promise((resolve) => setTimeout(resolve, remainingTime));

        setError(err instanceof Error ? err.message : "Une erreur est survenue");
        setIsLoading(false);
      }
    };

    enrichirSite();
  }, [identifiants, identifiantsKey, navigate, setEnrichmentData, track, tentative]);

  // Relance sur place : recharger la page appelait GET /enrichissement, qui est aussi une route d'API
  const handleRetry = () => {
    if (identifiants.length > 0) {
      setTentative((precedente) => precedente + 1);
    } else {
      navigate(ROUTES.ANALYSER);
    }
  };

  const handleBack = () => {
    navigate(ROUTES.ANALYSER);
  };

  return (
    <Layout>
      <div className="fr-mt-6w fr-mb-4w">
        {isLoading && (
          <div className="fr-container--fluid">
            <EnrichmentLoadingCallout />
          </div>
        )}

        {error && !isLoading && (
          <div className="fr-container--fluid">
            <ErrorAlert message={error} />
            <div className="fr-mt-4w fr-btns-group">
              <button className="fr-btn" onClick={handleRetry}>
                Réessayer
              </button>
              <button className="fr-btn fr-btn--secondary" onClick={handleBack}>
                Retour à l'accueil
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};
