import { DistancesIcpeParCategorie } from "./icpe.types";

// Libellés renvoyés par GéoRisques (aucune liste fermée dans la spec, cf. ADR-0059)
const REGIMES_CLASSES = ["autorisation", "enregistrement"];
const PREFIXE_EN_EXPLOITATION = "en exploitation";
const ETAT_FIN_EXPLOITATION = "en fin d'exploitation";
const STATUTS_SEVESO = ["seveso seuil haut", "seveso seuil bas"];

export type CategorieIcpe = keyof DistancesIcpeParCategorie | "horsRegle";

function normaliser(valeur: string | null | undefined): string {
  return (valeur ?? "").trim().toLowerCase().replace(/’/g, "'");
}

// Seules les installations soumises à autorisation ou enregistrement comptent. Un état
// d'activité non reconnu est écarté : il ne dit ni que le site tourne, ni qu'il a tourné.
export function classerInstallation(
  regime: string | null | undefined,
  etatActivite: string | null | undefined,
): CategorieIcpe {
  if (!REGIMES_CLASSES.includes(normaliser(regime))) return "horsRegle";

  const etat = normaliser(etatActivite);
  if (etat === "") return "etatNonRenseigne";
  if (etat.startsWith(PREFIXE_EN_EXPLOITATION)) return "enExploitation";
  if (etat === ETAT_FIN_EXPLOITATION) return "fermee";
  return "horsRegle";
}

export function estSeveso(statutSeveso: string | null | undefined): boolean {
  return STATUTS_SEVESO.includes(normaliser(statutSeveso));
}

export function distancesParCategorie(
  installations: {
    regime: string | null;
    etatActivite: string | null;
    distance: number;
  }[],
): DistancesIcpeParCategorie {
  const distances: DistancesIcpeParCategorie = {};

  for (const installation of installations) {
    const categorie = classerInstallation(installation.regime, installation.etatActivite);
    if (categorie === "horsRegle") continue;

    const actuelle = distances[categorie];
    if (actuelle === undefined || installation.distance < actuelle) {
      distances[categorie] = installation.distance;
    }
  }

  return distances;
}
