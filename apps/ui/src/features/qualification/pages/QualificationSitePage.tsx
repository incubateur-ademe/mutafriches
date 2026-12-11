import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ROUTES } from "../../../shared/config/routes.config";
import { Stepper } from "../../../shared/components/layout";
import { Layout } from "../../../shared/components/layout/Layout";
import { useFormContext } from "../../../shared/form/useFormContext";
import { useEventTracking } from "../../../shared/hooks/useEventTracking";
import { identifiantCadastralTracking } from "../../../shared/form/tracking.utils";
import { TypeEvenement } from "@mutafriches/shared-types";
import { StepNavigation } from "../components/StepNavigation";
import { SiteFormValues, DEFAULT_SITE_VALUES, ValidationErrors } from "../config/types";
import { SITE_FIELDS } from "../config/fields/site.fields";
import { validateSiteForm } from "../config/validators";
import { champBatiMasque, normaliserBati } from "../config/bati.coherence";
import {
  TOOLTIP_TYPE_PROPRIETAIRE_PRESELECTIONNE,
  mentionTypePreRempli,
} from "../config/type-proprietaire-presume";
import {
  EnrichedInfoField,
  FormSelectField,
  PollutionField,
  RaccordementEauField,
  IlotChaleurField,
} from "../components";
import { PresencePollution, deriverRaccordementEau } from "@mutafriches/shared-types";
import { DebugPanelGate } from "../../debug/components/DebugPanelGate";

export const QualificationSitePage: React.FC = () => {
  const navigate = useNavigate();
  const { state, setManualData, setCurrentStep, canAccessStep } = useFormContext();
  const { track } = useEventTracking();
  // Raccordement eau déduit automatiquement de la surface bâtie enrichie (BDNB)
  const raccordementEauAuto = deriverRaccordementEau(state.enrichmentData?.surfaceBati);
  // Type présumé par la DGFiP : présélectionné, l'utilisateur confirme ou corrige (ADR-0063)
  const typeProprietairePresume = state.enrichmentData?.typeProprietairePresume;
  const hasTrackedVisit = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [values, setValues] = useState<SiteFormValues>({
    ...DEFAULT_SITE_VALUES,
    typeProprietaire:
      (state.manualData?.typeProprietaire as SiteFormValues["typeProprietaire"]) ||
      typeProprietairePresume ||
      "",
    etatBatiInfrastructure:
      (state.manualData?.etatBatiInfrastructure as SiteFormValues["etatBatiInfrastructure"]) || "",
    presencePollution:
      (state.manualData?.presencePollution as SiteFormValues["presencePollution"]) || "",
    valeurArchitecturaleHistorique:
      (state.manualData
        ?.valeurArchitecturaleHistorique as SiteFormValues["valeurArchitecturaleHistorique"]) || "",
  });
  const [errors, setErrors] = useState<ValidationErrors<SiteFormValues>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Vérifier l'accès à cette étape
  useEffect(() => {
    if (!canAccessStep(1)) {
      navigate(ROUTES.ANALYSER);
      return;
    }
    setCurrentStep(1);

    // Tracker l'arrivée sur la page
    if (!hasTrackedVisit.current) {
      hasTrackedVisit.current = true;
      track(TypeEvenement.QUALIFICATION_SITE, {
        identifiantCadastral: identifiantCadastralTracking(
          state.enrichmentData,
          state.identifiantSite,
        ),
      });
    }
  }, [canAccessStep, navigate, setCurrentStep, track, state.enrichmentData, state.identifiantSite]);

  const handleChange = (fieldName: keyof SiteFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [fieldName]: value }));
    setTouched((prev) => ({ ...prev, [fieldName]: true }));

    // Valider le champ modifié
    if (touched[fieldName]) {
      const newErrors = validateSiteForm({ ...values, [fieldName]: value });
      setErrors((prev) => ({
        ...prev,
        [fieldName]: newErrors[fieldName],
      }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    // Marquer tous les champs comme touchés
    const allTouched: Record<string, boolean> = {};
    Object.keys(SITE_FIELDS).forEach((key) => {
      allTouched[key] = true;
    });
    setTouched(allTouched);

    // Valider tous les champs
    const validationErrors = validateSiteForm(values);
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length === 0) {
      const updatedManualData = {
        ...state.manualData,
        ...normaliserBati(values),
        // Valeur dérivée, jamais saisie par l'utilisateur
        raccordementEau: raccordementEauAuto,
      };
      setManualData(updatedManualData);
      navigate(ROUTES.QUALIFICATION_ENVIRONNEMENT);
    } else {
      setIsSubmitting(false);
    }
  };

  const handlePrevious = () => {
    navigate(ROUTES.ANALYSER);
  };

  if (!canAccessStep(1)) {
    return null;
  }

  const uiData = state.uiData;
  const champBatiCache = champBatiMasque(values);

  return (
    <Layout>
      <Stepper
        currentStep={1}
        totalSteps={3}
        currentStepTitle="Qualifier le site et son bâti"
        nextStepTitle="Qualifier l'environnement du site"
      />

      <form id="site-form" onSubmit={handleSubmit}>
        {/* Zone 1 */}
        <div className="fr-grid-row fr-grid-row--gutters">
          <EnrichedInfoField
            id="commune"
            label="Commune"
            value={uiData?.commune || "-"}
            tooltip={
              <>
                Récupéré depuis l'API IGN Cadastre :<br />
                <a
                  href="https://apicarto.ign.fr/api/doc/cadastre"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fr-link fr-text--xs"
                >
                  apicarto.ign.fr/api/doc/cadastre
                </a>
              </>
            }
          />

          <EnrichedInfoField
            id="identifiant-parcelle"
            label={
              uiData?.nombreParcelles && uiData.nombreParcelles > 1
                ? "Parcelles du site"
                : "Identifiant parcelle"
            }
            value={
              uiData?.identifiantsParcelles && uiData.identifiantsParcelles.length > 1
                ? uiData.identifiantsParcelles
                : uiData?.identifiantParcelle || "-"
            }
            tooltip={
              <>
                Récupéré depuis l'API IGN Cadastre :<br />
                <a
                  href="https://apicarto.ign.fr/api/doc/cadastre"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fr-link fr-text--xs"
                >
                  apicarto.ign.fr/api/doc/cadastre
                </a>
              </>
            }
          />

          <EnrichedInfoField
            id="surface-site"
            label="Surface du site"
            value={uiData?.surfaceParcelle || "-"}
            tooltip={
              <>
                Récupéré depuis l'API IGN Cadastre :<br />
                <a
                  href="https://apicarto.ign.fr/api/doc/cadastre"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fr-link fr-text--xs"
                >
                  apicarto.ign.fr/api/doc/cadastre
                </a>
              </>
            }
          />

          <EnrichedInfoField
            id="surface-batie"
            label="Surface bâtie"
            value={uiData?.surfaceBatie || "-"}
            tooltip={
              <>
                Récupéré depuis l'API BDNB :<br />
                <a
                  href="https://api-portail.bdnb.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fr-link fr-text--xs"
                >
                  api-portail.bdnb.io
                </a>
              </>
            }
          />

          <FormSelectField
            field={SITE_FIELDS.typeProprietaire}
            mention={mentionTypePreRempli(typeProprietairePresume, values.typeProprietaire)}
            value={values.typeProprietaire}
            onChange={(v) => handleChange("typeProprietaire", v)}
            error={touched.typeProprietaire ? errors.typeProprietaire : undefined}
            tooltip={`Renseignez à quel type de propriétaire le site appartient. Cette donnée permet d'apprécier la dureté foncière. ${TOOLTIP_TYPE_PROPRIETAIRE_PRESELECTIONNE}`}
          />
        </div>

        <hr className="fr-my-4w" />

        {/* Zone 2 */}
        <div className="fr-grid-row fr-grid-row--gutters">
          <EnrichedInfoField
            id="distance-raccordement"
            label="Distance au raccordement électrique"
            value={uiData?.distanceRaccordement || "-"}
            tooltip={
              <>
                Récupéré depuis l'API Enedis :<br />
                <a
                  href="https://data.enedis.fr/api/explore/v2.1/catalog/datasets"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fr-link fr-text--xs"
                >
                  data.enedis.fr/api/explore/v2.1/catalog/datasets
                </a>
              </>
            }
          />

          <RaccordementEauField
            value={raccordementEauAuto}
            tooltip="Déduit automatiquement de la présence de bâti sur le site (surface bâtie BDNB). Un site nu est considéré non raccordé."
          />

          <EnrichedInfoField
            id="distance-reseau-chaleur"
            label="Distance au réseau de chaleur"
            value={uiData?.distanceReseauChaleur || "-"}
            tooltip={
              <>
                Distance séparant le site du réseau de chaleur le plus proche.
                <br />
                Récupéré depuis l'API France Chaleur Urbaine :<br />
                <a
                  href="https://www.data.gouv.fr/dataservices/api-france-chaleur-urbaine"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fr-link fr-text--xs"
                >
                  data.gouv.fr/dataservices/api-france-chaleur-urbaine
                </a>
              </>
            }
          />
        </div>

        <hr className="fr-my-4w" />

        {/* Zone 3 */}
        <div className="fr-grid-row fr-grid-row--gutters">
          {champBatiCache !== "valeurArchitecturaleHistorique" && (
            <FormSelectField
              field={SITE_FIELDS.valeurArchitecturaleHistorique}
              value={values.valeurArchitecturaleHistorique}
              onChange={(v) => handleChange("valeurArchitecturaleHistorique", v)}
              error={
                touched.valeurArchitecturaleHistorique
                  ? errors.valeurArchitecturaleHistorique
                  : undefined
              }
              tooltip="Donnez nous votre avis sur l'intérêt architectural  et/ou patrimonial du bâti présent sur le site.  Ce critère est subjectif et relatif à votre appréciation."
            />
          )}

          {champBatiCache !== "etatBatiInfrastructure" && (
            <FormSelectField
              field={SITE_FIELDS.etatBatiInfrastructure}
              value={values.etatBatiInfrastructure}
              onChange={(v) => handleChange("etatBatiInfrastructure", v)}
              error={touched.etatBatiInfrastructure ? errors.etatBatiInfrastructure : undefined}
              tooltip="Renseignez l'état des constructions présentes sur le site. Le menu déroulant vous propose une graduation de l'état de dégradation."
            />
          )}
        </div>

        <hr className="fr-my-4w" />

        {/* Zone 4 - Pollution */}
        <div className="fr-grid-row fr-grid-row--gutters fr-mb-8w">
          <PollutionField
            value={values.presencePollution}
            onChange={(v) => handleChange("presencePollution", v as PresencePollution | "")}
            siteReferencePollue={uiData?.siteReferencePollue}
            error={touched.presencePollution ? errors.presencePollution : undefined}
            tooltip="Entrez l'information dont vous disposez sur la présence de pollution sur votre site (sol et bâti). Si la case 'Oui' est présélectionnée, c’est qu'une base de données nationale signale un risque de pollution à proximité : site pollué (ADEME) à moins de 500 m, installation classée (ICPE) soumise à autorisation ou à enregistrement, en exploitation ou fermée, à 100 m au plus, secteur d'information sur les sols (SIS) à moins de 1 km, ou ancien site industriel ou activité de service (CASIAS) à moins de 100 m."
          />

          <IlotChaleurField
            value={uiData?.ilotChaleurUrbain}
            tooltip={
              <>
                Donnée informative : elle n'entre pas dans le calcul de mutabilité. Issue de la
                cartographie nationale des indicateurs liés à l'îlot de chaleur urbain (CSTB), qui
                couvre environ 600 communes, et à l'intérieur de celles-ci les seules zones urbaines
                denses. Un site situé dans une commune étudiée mais hors de ces zones est réputé non
                concerné ; une commune absente du périmètre n'a pas été mesurée.
                <br />
                <a
                  href="https://www.data.gouv.fr/datasets/cartographie-nationale-des-indicateurs-lies-a-lilot-de-chaleur-urbain"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fr-link fr-text--xs"
                >
                  data.gouv.fr/datasets/cartographie-nationale-des-indicateurs-lies-a-lilot-de-chaleur-urbain
                </a>
              </>
            }
          />
        </div>
      </form>

      <StepNavigation
        onPrevious={handlePrevious}
        previousLabel="Précédent"
        nextLabel="Suivant"
        nextType="submit"
        formId="site-form"
        isLoading={isSubmitting}
      />

      <DebugPanelGate
        enrichmentData={state.enrichmentData}
        manualData={state.manualData}
        mutabilityData={null}
        identifiantSite={state.identifiantSite}
      />
    </Layout>
  );
};
