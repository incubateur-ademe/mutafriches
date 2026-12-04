import {
  RAYON_ICPE_POLLUTION_METRES,
  RAYON_ICPE_RISQUE_METRES,
  SEUIL_CAVITES_METRES,
} from "@mutafriches/shared-types";

export type StatutApiRisque = "expose" | "pollution" | "hors-regle" | "ok";

export const STATUT_API_RISQUE_LABELS: Record<StatutApiRisque, string> = {
  expose: "Exposé",
  pollution: "Pollution seule",
  "hors-regle": "Hors règle",
  ok: "OK",
};

// Statut au regard de la règle qui lit l'API, pas de la seule présence d'une fiche : les ICPE
// et les cavités sont cherchées à 1 km, plus loin que le seuil de leur règle
export function statutApiRisque(key: string, data: Record<string, unknown>): StatutApiRisque {
  if (key === "icpe") return statutIcpe(data);
  if (key === "cavites") return statutCavites(data);
  return data.exposition === true || data.presenceSis === true ? "expose" : "ok";
}

function statutIcpe(data: Record<string, unknown>): StatutApiRisque {
  const distances = (data.distancesParCategorie ?? {}) as Record<string, number | undefined>;
  const enExploitation = distances.enExploitation;
  if (enExploitation !== undefined && enExploitation <= RAYON_ICPE_RISQUE_METRES) return "expose";

  const classees = Object.values(distances).filter(
    (distance): distance is number => distance !== undefined,
  );
  if (classees.some((distance) => distance <= RAYON_ICPE_POLLUTION_METRES)) return "pollution";

  return data.presenceIcpe === true ? "hors-regle" : "ok";
}

function statutCavites(data: Record<string, unknown>): StatutApiRisque {
  if (data.exposition !== true) return "ok";
  const distance = data.distancePlusProche as number | undefined;
  return distance !== undefined && distance <= SEUIL_CAVITES_METRES ? "expose" : "hors-regle";
}
