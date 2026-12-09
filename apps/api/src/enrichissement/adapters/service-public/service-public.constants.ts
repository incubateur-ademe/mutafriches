export const SERVICE_PUBLIC_RECORDS_URL =
  "https://api-lannuaire.service-public.gouv.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/records";

export const SERVICE_PUBLIC_SOURCE = "API Service Public";
export const SERVICE_PUBLIC_TIMEOUT_MS = 10000;

// Maximum d'une page de l'API ; une commune compte au plus 6 fiches de type mairie
export const SERVICE_PUBLIC_LIMITE_FICHES = 100;

export const TYPE_SERVICE_MAIRIE = "mairie";

// Champs lus par l'adapter : évite de rapatrier les ~50 colonnes de chaque fiche
export const SERVICE_PUBLIC_CHAMPS = "nom,pivot,adresse,ancien_code_pivot";

// 5 chiffres, ou 2A / 2B suivi de 3 chiffres (Corse)
export const CODE_INSEE_REGEX = /^(?:\d{5}|2[AB]\d{3})$/;
