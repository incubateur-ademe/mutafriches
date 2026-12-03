import React from "react";
import { createPortal } from "react-dom";
import {
  EnrichissementOutputDto,
  MutabiliteOutputDto,
  RAYON_ICPE_DEFAUT_METRES,
} from "@mutafriches/shared-types";
import { SiteIdentificationSection } from "./sections/SiteIdentificationSection";
import { EnrichissementSection } from "./sections/EnrichissementSection";
import { DonneesComplementairesSection } from "./sections/DonneesComplementairesSection";
import { EvaluationSection } from "./sections/EvaluationSection";
import { DetailAlgorithmeSection } from "./sections/DetailAlgorithmeSection";
import { DiagnosticRisquesSection } from "./sections/DiagnosticRisquesSection";
import { DiagnosticZonagesSection } from "./sections/DiagnosticZonagesSection";
import { SourcesMetadataSection } from "./sections/SourcesMetadataSection";
import { RawJsonSection } from "./sections/RawJsonSection";
import { buildDonneesComplementaires } from "@features/resultats/utils/mutability.mapper";
import { useTiroir } from "../hooks/useTiroir";
import { estRayonIcpeDEssai } from "../utils/rayon-icpe-test.store";
import { RayonIcpeBadge } from "./RayonIcpeBadge";
import "./DebugPanel.css";

export interface DebugPanelProps {
  enrichmentData?: EnrichissementOutputDto;
  manualData?: Record<string, string>;
  mutabilityData: MutabiliteOutputDto | null;
  identifiantSite?: string;
}

export const DebugPanel: React.FC<DebugPanelProps> = ({
  enrichmentData,
  manualData,
  mutabilityData,
  identifiantSite,
}) => {
  const { isOpen, ouvrir: handleOpen, fermer: handleClose } = useTiroir();
  const rayonIcpeTest = enrichmentData?.rayonIcpeTest;

  const drawerContent = (
    <>
      {enrichmentData && (
        <RayonIcpeBadge rayon={enrichmentData.rayonIcpeTest ?? RAYON_ICPE_DEFAUT_METRES} />
      )}

      {/* Bouton flottant */}
      <button
        type="button"
        className="fr-btn debug-panel__trigger"
        onClick={handleOpen}
        title="Ouvrir le panneau de diagnostic"
        aria-label="Ouvrir le panneau de diagnostic"
      >
        <span className="fr-icon-search-line" aria-hidden="true" />
      </button>

      {/* Backdrop */}
      <div
        className={`debug-panel__backdrop ${isOpen ? "debug-panel__backdrop--visible" : ""}`}
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Tiroir */}
      <aside
        className={`debug-panel__drawer ${isOpen ? "debug-panel__drawer--open" : ""}`}
        role="complementary"
        aria-label="Panneau de diagnostic"
      >
        {/* En-tete */}
        <div className="debug-panel__header">
          <h2>
            <span className="fr-icon-search-line fr-icon--sm" aria-hidden="true" /> Diagnostic
          </h2>
          <button
            type="button"
            className="fr-btn--close fr-btn"
            onClick={handleClose}
            title="Fermer le panneau"
            aria-label="Fermer le panneau de diagnostic"
          >
            Fermer
          </button>
        </div>

        {/* Contenu scrollable */}
        <div className="debug-panel__content">
          {estRayonIcpeDEssai(rayonIcpeTest) && (
            <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-2w">
              <p>
                Essai : rayon ICPE de {rayonIcpeTest.toLocaleString("fr-FR")} m. Cette analyse n'est
                ni mise en cache ni enregistrée.
              </p>
            </div>
          )}

          <SiteIdentificationSection
            enrichmentData={enrichmentData}
            identifiantSite={identifiantSite}
          />

          <EnrichissementSection enrichmentData={enrichmentData} />

          <DiagnosticZonagesSection enrichmentData={enrichmentData} />

          <DonneesComplementairesSection manualData={manualData} />

          <EvaluationSection mutabilityData={mutabilityData} />

          <DetailAlgorithmeSection
            mutabilityData={mutabilityData}
            enrichissement={enrichmentData}
            complementaires={buildDonneesComplementaires(manualData ?? {})}
          />

          <DiagnosticRisquesSection enrichmentData={enrichmentData} />

          <SourcesMetadataSection enrichmentData={enrichmentData} />

          <RawJsonSection enrichmentData={enrichmentData} mutabilityData={mutabilityData} />
        </div>
      </aside>
    </>
  );

  return createPortal(drawerContent, document.body);
};
