import React from "react";
import { createPortal } from "react-dom";
import {
  RAYON_ICPE_DEFAUT_METRES,
  RAYONS_ICPE_TEST_METRES,
  type RayonIcpeTest,
} from "@mutafriches/shared-types";
import { useTiroir } from "../hooks/useTiroir";
import { formaterRayonIcpe } from "../utils/rayon-icpe-test.store";
import { RayonIcpeBadge } from "./RayonIcpeBadge";
import "./DebugPanel.css";

export interface RayonIcpePanelProps {
  rayon: RayonIcpeTest;
  onChange: (rayon: RayonIcpeTest) => void;
}

// Réglage d'essai du rayon de la règle ICPE, avant de lancer l'analyse (ADR-0057)
export const RayonIcpePanel: React.FC<RayonIcpePanelProps> = ({ rayon, onChange }) => {
  const { isOpen, ouvrir, fermer } = useTiroir();

  return createPortal(
    <>
      <RayonIcpeBadge rayon={rayon} />

      <button
        type="button"
        className="fr-btn debug-panel__trigger"
        onClick={ouvrir}
        title="Régler le rayon ICPE d'essai"
        aria-label="Régler le rayon ICPE d'essai"
      >
        <span className="fr-icon-equalizer-line" aria-hidden="true" />
      </button>

      <div
        className={`debug-panel__backdrop ${isOpen ? "debug-panel__backdrop--visible" : ""}`}
        onClick={fermer}
        aria-hidden="true"
      />

      <aside
        className={`debug-panel__drawer ${isOpen ? "debug-panel__drawer--open" : ""}`}
        role="complementary"
        aria-label="Réglages d'essai"
      >
        <div className="debug-panel__header">
          <h2>
            <span className="fr-icon-equalizer-line fr-icon--sm" aria-hidden="true" /> Réglages
            d'essai
          </h2>
          <button
            type="button"
            className="fr-btn--close fr-btn"
            onClick={fermer}
            title="Fermer le panneau"
            aria-label="Fermer le panneau de réglages d'essai"
          >
            Fermer
          </button>
        </div>

        <div className="debug-panel__content">
          <fieldset className="fr-fieldset" id="rayon-icpe" aria-labelledby="rayon-icpe-legend">
            <legend
              className="fr-fieldset__legend--regular fr-fieldset__legend"
              id="rayon-icpe-legend"
            >
              Rayon de recherche des installations classées (ICPE)
              <span className="fr-hint-text">
                S'applique au critère « risques technologiques » et à la pré-sélection « présence de
                pollution » de la prochaine analyse.
              </span>
            </legend>
            {RAYONS_ICPE_TEST_METRES.map((valeur) => (
              <div className="fr-fieldset__element" key={valeur}>
                <div className="fr-radio-group">
                  <input
                    type="radio"
                    id={`rayon-icpe-${valeur}`}
                    name="rayon-icpe"
                    value={valeur}
                    checked={rayon === valeur}
                    onChange={() => onChange(valeur)}
                  />
                  <label className="fr-label" htmlFor={`rayon-icpe-${valeur}`}>
                    {formaterRayonIcpe(valeur)}
                    {valeur === RAYON_ICPE_DEFAUT_METRES && (
                      <span className="fr-hint-text">Règle en vigueur</span>
                    )}
                  </label>
                </div>
              </div>
            ))}
          </fieldset>

          <div className="fr-callout fr-callout--sm">
            <p className="fr-callout__text fr-text--sm">
              Seules comptent les installations soumises à autorisation ou à enregistrement : en
              exploitation pour le risque, en exploitation ou fermées pour la pollution.
            </p>
            <p className="fr-callout__text fr-text--sm">
              Ce réglage ne change que les ICPE. Les autres sources gardent leur rayon : un secteur
              d'information sur les sols (SIS) à moins de 1 km déclenche toujours le risque et la
              pollution, quel que soit le rayon choisi ici.
            </p>
          </div>
        </div>
      </aside>
    </>,
    document.body,
  );
};
