import React from "react";
import { RAYON_ICPE_DEFAUT_METRES } from "@mutafriches/shared-types";
import { formaterRayonIcpe } from "../utils/rayon-icpe-test.store";

interface RayonIcpeBadgeProps {
  rayon: number;
}

// Rappel permanent du rayon ICPE, au-dessus du bouton flottant des panneaux d'essai (ADR-0057)
export const RayonIcpeBadge: React.FC<RayonIcpeBadgeProps> = ({ rayon }) => {
  const essai = rayon !== RAYON_ICPE_DEFAUT_METRES;

  return (
    <span
      className={`fr-badge fr-badge--sm ${essai ? "fr-badge--warning" : "fr-badge--info"} fixed right-[1.5rem] bottom-[5rem] z-[1100] normal-case! shadow-[0_4px_12px_rgba(0,0,0,0.15)]`}
      title="Rayon de recherche des installations classées (ICPE)"
    >
      Rayon ICPE : {formaterRayonIcpe(rayon)}
      {essai ? " (essai)" : ""}
    </span>
  );
};
