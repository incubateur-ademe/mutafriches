import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Layout } from "../../../shared/components/layout/Layout";
import { ROUTES } from "../../../shared/config/routes.config";
import { ParcelleSelectionMap } from "../components/parcelle-map/ParcelleSelectionMap";
import { MutabilityAccordion } from "../components/MutabilityAccordion";
import { useFormContext } from "../../../shared/form/useFormContext";
import { useIsIframeMode } from "../../../shared/iframe/useIframe";
import { RAYON_ICPE_DEFAUT_METRES, type RayonIcpeTest } from "@mutafriches/shared-types";
import { RayonIcpePanelGate } from "../../debug/components/RayonIcpePanelGate";
import {
  ecrireRayonIcpeTest,
  estRayonIcpeDEssai,
  lireRayonIcpeTest,
} from "../../debug/utils/rayon-icpe-test.store";

export const AnalyserPage: React.FC = () => {
  const navigate = useNavigate();
  const { resetForm, state } = useFormContext();
  const isInIframe = useIsIframeMode();
  const [rayonIcpe, setRayonIcpe] = useState<RayonIcpeTest>(lireRayonIcpeTest);

  const handleRayonIcpe = (rayon: RayonIcpeTest): void => {
    ecrireRayonIcpeTest(rayon);
    setRayonIcpe(rayon);
  };

  const handleAnalyze = (identifiants: string[]) => {
    // Reset le formulaire si on recommence une analyse
    if (state.enrichmentData) {
      resetForm();
    }

    navigate(ROUTES.ENRICHISSEMENT, { state: { identifiants, rayonIcpe } });
  };

  return (
    <Layout>
      {state.completedSteps.length > 0 && (
        <div className="fr-alert fr-alert--info fr-mb-3w">
          <h3 className="fr-alert__title">Analyse en cours</h3>
          <p>Vous avez une analyse en cours. Voulez-vous continuer ou recommencer ?</p>
          <div className="fr-mt-2w">
            <button
              className="fr-btn"
              onClick={() => {
                navigate(ROUTES.QUALIFICATION_SITE);
              }}
            >
              Continuer l'analyse
            </button>
            <button
              className="fr-btn fr-btn--secondary fr-ml-2w"
              onClick={() => {
                resetForm();
              }}
            >
              Recommencer
            </button>
          </div>
        </div>
      )}

      <div className={isInIframe ? "fr-mt-2w fr-mb-2w" : "fr-mt-6w fr-mb-4w"}>
        {/* En iframe, l'usager est déjà dans l'outil d'un intégrateur : on garde l'accroche d'origine */}
        {isInIframe ? (
          <>
            <h1>Trouver le bon usage pour une friche</h1>

            <p className="fr-text--lead">
              <strong>
                Pour démarrer l'analyse de l'usage le plus adapté à votre site en friche,
              </strong>{" "}
              sélectionner une parcelle sur la carte. Vous pouvez la rechercher en entrant son
              adresse exacte ou une adresse approchante.
              <br />
              Sélectionner la parcelle et cliquer sur 'Analyser ce site'.
            </p>
          </>
        ) : (
          <>
            <h1>Tester Mutafriches sur un de vos sites</h1>

            <p className="fr-text--lead">
              <strong>Avant d'intégrer Mutafriches dans vos propres outils</strong>, testez
              l'analyse de l'usage le plus adapté sur un de vos sites en friche. Sélectionnez une ou
              plusieurs parcelles adjacentes sur la carte directement ou en indiquant leur adresse
              dans la barre de recherche puis cliquez sur "Analyser ce site".
            </p>
          </>
        )}

        {estRayonIcpeDEssai(rayonIcpe) && (
          <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-2w">
            <p>
              Essai en cours : rayon ICPE de {rayonIcpe.toLocaleString("fr-FR")} m au lieu de{" "}
              {RAYON_ICPE_DEFAUT_METRES} m. La prochaine analyse ne sera ni mise en cache ni
              enregistrée.
            </p>
          </div>
        )}

        <ParcelleSelectionMap onAnalyze={handleAnalyze} height="500px" />

        <RayonIcpePanelGate rayon={rayonIcpe} onChange={handleRayonIcpe} />

        <MutabilityAccordion />
      </div>
    </Layout>
  );
};
