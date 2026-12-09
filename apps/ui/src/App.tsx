import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { ROUTES } from "./shared/config/routes.config";
import { Tests } from "./features/tests/pages/TestsPage";
import { IframeProvider } from "./shared/iframe/IframeProvider";
import { FormProvider } from "./shared/form/FormProvider";
import { TestIframe } from "./features/tests/test-iframe/pages/TestIframe";
import { TestCallback } from "./features/tests/test-iframe/pages/TestCallback";
import { DiagnosticParcellePage } from "./features/tests/test-idu-diagnostic/pages/DiagnosticParcellePage";
import { ResolutionIduPage } from "./features/tests/test-resolution-idu/pages/ResolutionIduPage";
import { ComparaisonCartofrichesPage } from "./features/tests/test-comparaison-cartofriches/pages/ComparaisonCartofrichesPage";
import { isComparaisonCartofrichesEnabled } from "./shared/config/feature-flags.config";
import { useEventTracking } from "./shared/hooks/useEventTracking";
import { useEffect, useRef } from "react";
import { CanalIntegrateur, TypeEvenement } from "@mutafriches/shared-types";
import { useIframe } from "./shared/iframe/useIframe";
import { ScrollToTop } from "./shared/components/common/ScrollToTop";
import { Matomo } from "./shared/analytics/Matomo";

// Pages
import { LandingPage } from "./features/landing/pages/LandingPage";
import { AnalyserPage } from "./features/analyser/pages/AnalyserPage";
import { EnrichissementPage } from "./features/analyser/pages/EnrichissementPage";
import { QualificationSitePage } from "./features/qualification/pages/QualificationSitePage";
import { QualificationEnvironnementPage } from "./features/qualification/pages/QualificationEnvironnementPage";
import { QualificationRisquesPage } from "./features/qualification/pages/QualificationRisquesPage";
import { ResultatsPage } from "./features/resultats/pages/ResultatsPage";
import { StatistiquesPage } from "./features/statistiques/pages/StatistiquesPage";
import { MultisitePage } from "./features/partenaires/core/pages/MultisitePage";
import { PartenairesPage } from "./features/partenaires/core/pages/PartenairesPage";
import { ComprendreAnalysesPage } from "./features/comprendre-analyses/pages/ComprendreAnalysesPage";
import { IntegrerMutafrichesPage } from "./features/integrer/pages/IntegrerMutafrichesPage";
import { TutorielQgisPage } from "./features/integrer/pages/TutorielQgisPage";
import { DocumentationApiPage } from "./features/integrer/pages/DocumentationApiPage";
import { DocumentationIframePage } from "./features/integrer/pages/DocumentationIframePage";
import { DonneesUtiliseesPage } from "./features/donnees-utilisees/pages/DonneesUtiliseesPage";
import { DocumentationSourcesPage } from "./features/documentation-sources/pages/DocumentationSourcesPage";
import { MentionsLegalesPage } from "./features/legal/pages/MentionsLegalesPage";
import { PolitiqueConfidentialitePage } from "./features/legal/pages/PolitiqueConfidentialitePage";
import { AccessibilitePage } from "./features/legal/pages/AccessibilitePage";

function AppContent() {
  const { track } = useEventTracking();
  const hasTrackedVisit = useRef(false);
  const { isReady } = useIframe();
  const { pathname } = useLocation();
  const dernierePageVue = useRef<string | null>(null);

  // Tracker la visite une seule fois
  useEffect(() => {
    if (!isReady) return;
    if (hasTrackedVisit.current) return;

    hasTrackedVisit.current = true;
    track(TypeEvenement.VISITE);
  }, [track, isReady]);

  // Une page vue par chemin affiché. La référence écarte le doublon d'une redirection, dont
  // l'adresse est déjà remplacée quand l'effet de l'ancien chemin s'exécute.
  useEffect(() => {
    if (!isReady) return;
    const page = window.location.pathname;
    if (dernierePageVue.current === page) return;

    dernierePageVue.current = page;
    track(TypeEvenement.PAGE_VUE);
  }, [track, isReady, pathname]);

  return (
    <>
      <ScrollToTop />
      <Matomo />
      <Routes>
        {/* Landing page */}
        <Route path={ROUTES.HOME} element={<LandingPage />} />

        {/* Parcours principal */}
        <Route path={ROUTES.ANALYSER} element={<AnalyserPage />} />
        <Route path={ROUTES.ENRICHISSEMENT} element={<EnrichissementPage />} />
        <Route path={ROUTES.QUALIFICATION_SITE} element={<QualificationSitePage />} />
        <Route
          path={ROUTES.QUALIFICATION_ENVIRONNEMENT}
          element={<QualificationEnvironnementPage />}
        />
        <Route path={ROUTES.QUALIFICATION_RISQUES} element={<QualificationRisquesPage />} />
        <Route path={ROUTES.RESULTATS} element={<ResultatsPage />} />

        {/* Statistiques */}
        <Route path={ROUTES.STATISTIQUES} element={<StatistiquesPage />} />

        {/* Documentation */}
        <Route path={ROUTES.COMPRENDRE_ANALYSES} element={<ComprendreAnalysesPage />} />
        <Route path={ROUTES.INTEGRER} element={<IntegrerMutafrichesPage />} />
        <Route
          path={ROUTES.FORMULAIRE_PAGE_MULTISITES}
          element={<IntegrerMutafrichesPage formulaireOuvert={CanalIntegrateur.PAGE} />}
        />
        <Route
          path={ROUTES.FORMULAIRE_API}
          element={<IntegrerMutafrichesPage formulaireOuvert={CanalIntegrateur.API} />}
        />
        <Route path={ROUTES.TUTORIEL_QGIS} element={<TutorielQgisPage />} />
        <Route path={ROUTES.DOCUMENTATION_API} element={<DocumentationApiPage />} />
        <Route path={ROUTES.DOCUMENTATION_IFRAME} element={<DocumentationIframePage />} />
        <Route
          path={ROUTES.DOCUMENTATION_INTEGRATION}
          element={<Navigate to={ROUTES.DOCUMENTATION_API} replace />}
        />

        {/* Statut technique */}
        <Route path={ROUTES.DONNEES_UTILISEES} element={<DonneesUtiliseesPage />} />
        <Route path={ROUTES.DOCUMENTATION_SOURCES} element={<DocumentationSourcesPage />} />

        {/* Pages légales */}
        <Route path={ROUTES.MENTIONS_LEGALES} element={<MentionsLegalesPage />} />
        <Route path={ROUTES.POLITIQUE_CONFIDENTIALITE} element={<PolitiqueConfidentialitePage />} />
        <Route path={ROUTES.ACCESSIBILITE} element={<AccessibilitePage />} />

        {/* Partenaires */}
        <Route path={ROUTES.PARTENAIRES} element={<PartenairesPage />} />
        <Route path={ROUTES.PARTENAIRE_DETAIL} element={<MultisitePage />} />

        {/* Routes pour les tests */}
        <Route path={ROUTES.TESTS} element={<Tests />} />
        <Route path={ROUTES.TEST_IFRAME} element={<TestIframe />} />
        <Route path={ROUTES.TEST_CALLBACK} element={<TestCallback />} />
        <Route path={ROUTES.TEST_DIAGNOSTIC_PARCELLE} element={<DiagnosticParcellePage />} />
        <Route path={ROUTES.TEST_RESOLUTION_IDU} element={<ResolutionIduPage />} />
        {isComparaisonCartofrichesEnabled() && (
          <Route
            path={ROUTES.TEST_COMPARAISON_CARTOFRICHES}
            element={<ComparaisonCartofrichesPage />}
          />
        )}
      </Routes>
    </>
  );
}

function App() {
  return (
    <IframeProvider>
      <FormProvider>
        <AppContent />
      </FormProvider>
    </IframeProvider>
  );
}

export default App;
