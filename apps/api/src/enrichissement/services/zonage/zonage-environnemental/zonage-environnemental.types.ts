import { ZonageEnvironnemental } from "@mutafriches/shared-types";

// Dans EvaluationZonageEnvironnemental, une détection à null est indéterminée (route en échec),
// jamais une absence : l'absence est un résultat avec present = false.

export interface ResultatNatura2000 {
  present: boolean;
  nombreZones: number;
}

export interface ResultatZnieff {
  present: boolean;
  type1: boolean;
  type2: boolean;
  nombreZones: number;
}

export interface ResultatParcNaturel {
  present: boolean;
  type: "regional" | "national" | null;
  nom?: string;
}

export interface ResultatReserveNaturelle {
  present: boolean;
  nombreReserves: number;
}

export interface EvaluationZonageEnvironnemental {
  natura2000: ResultatNatura2000 | null;
  znieff: ResultatZnieff | null;
  parcNaturel: ResultatParcNaturel | null;
  reserveNaturelle: ResultatReserveNaturelle | null;
  /** undefined = indéterminé : une détection nécessaire au classement a échoué */
  zonageFinal: ZonageEnvironnemental | undefined;
}
