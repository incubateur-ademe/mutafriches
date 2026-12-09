import React, { useState } from "react";
import {
  RAYON_ICPE_POLLUTION_METRES,
  RAYON_ICPE_RISQUE_METRES,
  SEUIL_CAVITES_METRES,
} from "@mutafriches/shared-types";
import type { EnrichissementOutputDto } from "@mutafriches/shared-types";
import { DsfrAccordion } from "@shared/components/dsfr/DsfrAccordion";
import { STATUT_API_RISQUE_LABELS, statutApiRisque } from "../../utils/diagnostic-risques.utils";
import type { StatutApiRisque } from "../../utils/diagnostic-risques.utils";

// TODO: supprimer après analyse

/** Clés des 13 APIs GeoRisques dans l'ordre d'affichage */
const GEORISQUES_APIS = [
  { key: "rga", label: "RGA (Retrait-Gonflement Argiles)", exploite: "naturel" },
  { key: "cavites", label: "Cavités souterraines", exploite: "naturel" },
  { key: "sis", label: "SIS (Secteurs d'Information sur les Sols)", exploite: "techno" },
  { key: "icpe", label: "ICPE (Installations Classées)", exploite: "techno" },
  { key: "catnat", label: "CATNAT (Catastrophes Naturelles)", exploite: null },
  { key: "zonageSismique", label: "Zonage sismique", exploite: null },
  { key: "mvt", label: "MVT (Mouvements de Terrain)", exploite: null },
  { key: "tri", label: "TRI (Territoires à Risques d'Inondation)", exploite: "naturel" },
  { key: "triZonage", label: "TRI Zonage", exploite: null },
  { key: "azi", label: "AZI (Atlas Zones Inondables)", exploite: "naturel" },
  { key: "papi", label: "PAPI (Programmes Prévention Inondations)", exploite: "naturel" },
  { key: "ppr", label: "PPR (Plans de Prévention des Risques)", exploite: "naturel" },
  { key: "old", label: "OLD (Obligations Débroussaillement)", exploite: null },
] as const;

interface DiagnosticRisquesSectionProps {
  enrichmentData?: EnrichissementOutputDto;
  noWrapper?: boolean;
}

/**
 * Retourne un résumé lisible pour une API GeoRisques
 */
function getApiSummary(key: string, data: Record<string, unknown>): string {
  switch (key) {
    case "rga": {
      const alea = data.alea as string | undefined;
      const code = data.codeExposition as string | undefined;
      return `Aléa : ${alea ?? "?"} (code ${code ?? "?"})`;
    }
    case "cavites": {
      const n = data.nombreCavites as number | undefined;
      const dist = data.distancePlusProche as number | undefined;
      const types = data.typesCavites as string[] | undefined;
      const parts = [`${n ?? 0} cavité(s)`];
      if (dist != null) parts.push(`plus proche : ${Math.round(dist)} m`);
      if (types?.length) parts.push(`types : ${types.join(", ")}`);
      if (n) parts.push(`règle : ${SEUIL_CAVITES_METRES} m`);
      return parts.join(" | ");
    }
    case "sis": {
      const n = data.nombreSis as number | undefined;
      const presence = data.presenceSis as boolean | undefined;
      return presence ? `${n ?? "?"} SIS trouvé(s)` : "Aucun SIS";
    }
    case "icpe": {
      const n = data.nombreIcpe as number | undefined;
      const dist = data.distancePlusProche as number | undefined;
      const seveso = data.presenceSeveso as boolean | undefined;
      const pn = data.presencePrioriteNationale as boolean | undefined;
      const classees = data.distancesParCategorie as Record<string, number> | undefined;
      const parts = [`${n ?? 0} fiche(s)`];
      if (dist != null) parts.push(`plus proche : ${Math.round(dist)} m`);
      if (classees?.enExploitation != null) {
        parts.push(`en exploitation : ${Math.round(classees.enExploitation)} m`);
      }
      if (classees?.fermee != null) parts.push(`fermée : ${Math.round(classees.fermee)} m`);
      if (classees?.etatNonRenseigne != null) {
        parts.push(`état non renseigné : ${Math.round(classees.etatNonRenseigne)} m`);
      }
      if (seveso) parts.push("SEVESO");
      if (pn) parts.push("Priorité nationale");
      if (n) {
        parts.push(
          `règle : ${RAYON_ICPE_RISQUE_METRES} m (risque), ${RAYON_ICPE_POLLUTION_METRES} m (pollution)`,
        );
      }
      return parts.join(" | ");
    }
    case "catnat": {
      const n = data.nombreEvenements as number | undefined;
      const types = data.typesRisques as string[] | undefined;
      if (!n) return "Aucun événement";
      const parts = [`${n} événement(s)`];
      if (types?.length) parts.push(types.join(", "));
      return parts.join(" | ");
    }
    case "zonageSismique": {
      const zone = data.codeZone as string | undefined;
      const libelle = data.libelle as string | undefined;
      return `Zone ${zone ?? "?"} : ${libelle ?? "?"}`;
    }
    case "mvt": {
      const n = data.nombreMouvements as number | undefined;
      const types = data.typesMouvements as string[] | undefined;
      if (!n) return "Aucun mouvement";
      const parts = [`${n} mouvement(s)`];
      if (types?.length) parts.push(types.join(", "));
      return parts.join(" | ");
    }
    case "tri": {
      const n = data.nombreTri as number | undefined;
      const risques = data.risquesUniques as string[] | undefined;
      if (!n) return "Aucun TRI";
      const parts = [`${n} TRI`];
      if (risques?.length) parts.push(risques.join(", "));
      return parts.join(" | ");
    }
    case "triZonage": {
      const n = data.nombreTri as number | undefined;
      const types = data.typesInondation as string[] | undefined;
      if (!n) return "Aucun TRI zonage";
      const parts = [`${n} TRI zonage`];
      if (types?.length) parts.push(types.join(", "));
      return parts.join(" | ");
    }
    case "azi": {
      const n = data.nombreAzi as number | undefined;
      if (!n) return "Aucun AZI";
      return `${n} AZI`;
    }
    case "papi": {
      const n = data.nombrePapi as number | undefined;
      const enCours = data.papiEnCours as number | undefined;
      if (!n) return "Aucun PAPI";
      return `${n} PAPI (${enCours ?? 0} en cours)`;
    }
    case "ppr": {
      const n = data.nombrePpr as number | undefined;
      const modeles = data.modelesProcedure as string[] | undefined;
      const inondation = data.expositionInondation as boolean | undefined;
      if (!n) return "Aucun PPR sur le site";
      const parts = [`${n} PPR`];
      if (modeles?.length) parts.push(modeles.join(", "));
      parts.push(inondation ? "couvre l'inondation" : "hors inondation");
      return parts.join(" | ");
    }
    case "old": {
      const expo = data.exposition as boolean | undefined;
      const commune = data.commune as string | undefined;
      return expo ? `Obligation : Oui (${commune ?? ""})` : "Pas d'obligation";
    }
    default:
      return "Données disponibles";
  }
}

const STATUT_BADGE_CLASSES: Record<StatutApiRisque, string> = {
  expose: "fr-badge--warning",
  pollution: "fr-badge--warning",
  "hors-regle": "fr-badge--info",
  ok: "fr-badge--success",
};

export const DiagnosticRisquesSection: React.FC<DiagnosticRisquesSectionProps> = ({
  enrichmentData,
  noWrapper = false,
}) => {
  const [expandedApis, setExpandedApis] = useState<Set<string>>(new Set());

  const risques = enrichmentData?.risquesGeorisques as Record<string, unknown> | undefined;

  if (!enrichmentData || !risques) {
    const empty = <p className="fr-text--sm">Données GeoRisques non disponibles.</p>;
    if (noWrapper) return empty;
    return <DsfrAccordion title="Diagnostic risques">{empty}</DsfrAccordion>;
  }

  const metadata = risques.metadata as
    | {
        sourcesUtilisees: string[];
        sourcesEchouees: string[];
        fiabilite: number;
      }
    | undefined;

  const toggleExpand = (key: string) => {
    setExpandedApis((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const content = (
    <>
      {/* Résumé exploitation */}
      <h4 className="debug-panel__subtitle">Données exploitées par l'algorithme</h4>
      <dl className="debug-panel__data-grid">
        <dt>RGA (final)</dt>
        <dd>
          <span
            className={`fr-badge fr-badge--sm ${
              enrichmentData.risqueRetraitGonflementArgile === "fort"
                ? "fr-badge--error"
                : enrichmentData.risqueRetraitGonflementArgile === "faible-ou-moyen"
                  ? "fr-badge--warning"
                  : "fr-badge--success"
            }`}
          >
            {enrichmentData.risqueRetraitGonflementArgile ?? "Non disponible"}
          </span>
        </dd>
        <dt>Cavités (final)</dt>
        <dd>
          <span
            className={`fr-badge fr-badge--sm ${
              enrichmentData.risqueCavitesSouterraines === "oui"
                ? "fr-badge--error"
                : "fr-badge--success"
            }`}
          >
            {enrichmentData.risqueCavitesSouterraines ?? "Non disponible"}
          </span>
        </dd>
        <dt>Inondations (final)</dt>
        <dd>
          <span
            className={`fr-badge fr-badge--sm ${
              enrichmentData.risqueInondation === "oui" ? "fr-badge--error" : "fr-badge--success"
            }`}
          >
            {enrichmentData.risqueInondation ?? "Non disponible"}
          </span>
        </dd>
        <dt>Risques technologiques (final)</dt>
        <dd>
          <span
            className={`fr-badge fr-badge--sm ${
              enrichmentData.presenceRisquesTechnologiques ? "fr-badge--error" : "fr-badge--success"
            }`}
          >
            {enrichmentData.presenceRisquesTechnologiques ? "Oui" : "Non"}
          </span>
        </dd>
      </dl>

      {/* Fiabilité GeoRisques */}
      {metadata && (
        <div className="diag-risques__fiabilite">
          <span className="fr-text--xs">
            APIs GeoRisques : {metadata.sourcesUtilisees.length}/13 OK
            {metadata.sourcesEchouees.length > 0 && (
              <>, {metadata.sourcesEchouees.length} en échec</>
            )}
          </span>
        </div>
      )}

      {/* Tableau des 13 APIs */}
      <h4 className="debug-panel__subtitle">Détail des 13 APIs GeoRisques</h4>
      <table className="debug-panel__usage-table diag-risques__table">
        <thead>
          <tr>
            <th>API</th>
            <th>Statut</th>
            <th>Résumé</th>
            <th>Utilisé</th>
          </tr>
        </thead>
        <tbody>
          {GEORISQUES_APIS.map(({ key, label, exploite }) => {
            const apiData = risques[key] as Record<string, unknown> | undefined;
            const isExpanded = expandedApis.has(key);
            const statut = apiData ? statutApiRisque(key, apiData) : "ok";
            const expo = statut === "expose" || statut === "pollution";

            return (
              <React.Fragment key={key}>
                <tr className={`diag-risques__row ${expo ? "diag-risques__row--alerte" : ""}`}>
                  <td className="diag-risques__api-name">
                    <button
                      type="button"
                      className="diag-risques__expand-btn"
                      onClick={() => apiData && toggleExpand(key)}
                      disabled={!apiData}
                      title={apiData ? "Voir le détail JSON" : "Pas de données"}
                    >
                      <span style={{ fontSize: "0.625rem", marginRight: "0.25rem" }}>
                        {isExpanded ? "\u25BC" : "\u25B6"}
                      </span>
                      {label}
                    </button>
                  </td>
                  <td>
                    {apiData ? (
                      <span className={`fr-badge fr-badge--sm ${STATUT_BADGE_CLASSES[statut]}`}>
                        {STATUT_API_RISQUE_LABELS[statut]}
                      </span>
                    ) : (
                      <span className="fr-badge fr-badge--sm fr-badge--error">Échec</span>
                    )}
                  </td>
                  <td className="diag-risques__summary">
                    {apiData ? getApiSummary(key, apiData) : "Non disponible"}
                  </td>
                  <td className="diag-risques__exploite">
                    {exploite === "naturel" ? (
                      <span className="fr-badge fr-badge--sm fr-badge--blue-ecume">Naturel</span>
                    ) : exploite === "techno" ? (
                      <span className="fr-badge fr-badge--sm fr-badge--purple-glycine">Techno</span>
                    ) : (
                      <span className="fr-text--xs" style={{ color: "#999" }}>
                        Non exploité
                      </span>
                    )}
                  </td>
                </tr>
                {/* Détail JSON expandable */}
                {isExpanded && apiData && (
                  <tr>
                    <td colSpan={4}>
                      <pre className="debug-panel__json">{JSON.stringify(apiData, null, 2)}</pre>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </>
  );

  if (noWrapper) return content;

  return <DsfrAccordion title="Diagnostic risques">{content}</DsfrAccordion>;
};
