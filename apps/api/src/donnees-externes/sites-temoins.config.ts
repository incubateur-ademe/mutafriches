import { SourceEnrichissement } from "@mutafriches/shared-types";

// Valeur attendue d'un champ du DTO d'enrichissement. Ne retenir que des faits durables : une
// appartenance, un type de plan, un seuil large. Jamais un décompte exact ni une distance au mètre.
export type RegleAttendu =
  { egal: string | number | boolean } | { contient: string } | { auPlus: number };

export interface AttenduTemoin {
  /** Chemin pointé dans le DTO d'enrichissement (ex : "risquesGeorisques.ppr.exposition") */
  champ: string;
  /** Source qui porte le champ : si elle a échoué, l'écart n'est pas jugé */
  source: SourceEnrichissement;
  regle: RegleAttendu;
}

export interface SiteTemoin {
  cle: string;
  identifiant: string;
  adresse: string;
  /** Ce que la parcelle permet de vérifier */
  raison: string;
  attendus: AttenduTemoin[];
}

// Parcelles de référence rejouées chaque jour par les vrais adapters (ADR-0064). Chaque attendu a
// été vérifié à la main le 2026-12-09 ; corriger l'attendu si le terrain change vraiment.
export const SITES_TEMOINS: readonly SiteTemoin[] = [
  {
    cle: "montereau-ppr-inondation",
    identifiant: "77305000AV0498",
    adresse: "Montereau-Fault-Yonne (77), parcelle AV 0498",
    raison: "Parcelle couverte par un plan de prévention du risque inondation (PPRN-I)",
    attendus: [
      {
        champ: "risquesGeorisques.ppr.expositionInondation",
        source: SourceEnrichissement.GEORISQUES_PPR,
        regle: { egal: true },
      },
      {
        champ: "risquesGeorisques.ppr.modelesProcedure",
        source: SourceEnrichissement.GEORISQUES_PPR,
        regle: { contient: "PPRN-I" },
      },
      {
        champ: "risquesGeorisques.old.exposition",
        source: SourceEnrichissement.GEORISQUES_OLD,
        regle: { egal: false },
      },
    ],
  },
  {
    cle: "montereau-sans-ppr",
    identifiant: "77305000AS0014",
    adresse: "Montereau-Fault-Yonne (77), parcelle AS 0014",
    raison: "Même commune, hors de tout plan de prévention : une absence qui doit le rester",
    attendus: [
      {
        champ: "risquesGeorisques.ppr.exposition",
        source: SourceEnrichissement.GEORISQUES_PPR,
        regle: { egal: false },
      },
      {
        champ: "zonagePatrimonial",
        source: SourceEnrichissement.API_CARTO_GPU,
        regle: { egal: "perimetre-abf" },
      },
      {
        champ: "distanceReseauChaleur",
        source: SourceEnrichissement.FRANCE_CHALEUR_URBAINE,
        regle: { auPlus: 500 },
      },
    ],
  },
  {
    cle: "langlade-debroussaillement",
    identifiant: "30138000AN0120",
    adresse: "Langlade (30), parcelle AN 0120",
    raison: "Obligation légale de débroussaillement et plan incendie de forêt, hors inondation",
    attendus: [
      {
        champ: "risquesGeorisques.old.exposition",
        source: SourceEnrichissement.GEORISQUES_OLD,
        regle: { egal: true },
      },
      {
        champ: "risquesGeorisques.ppr.modelesProcedure",
        source: SourceEnrichissement.GEORISQUES_PPR,
        regle: { contient: "PPRN-IF" },
      },
      {
        champ: "risquesGeorisques.ppr.expositionInondation",
        source: SourceEnrichissement.GEORISQUES_PPR,
        regle: { egal: false },
      },
    ],
  },
  {
    cle: "lamotte-beuvron-natura-2000",
    identifiant: "41106000AK0352",
    adresse: "41 avenue de l'Hôtel de Ville, 41600 Lamotte-Beuvron, parcelle AK 0352",
    raison: "Parcelle en site Natura 2000 (Sologne)",
    attendus: [
      {
        champ: "zonageEnvironnemental",
        source: SourceEnrichissement.API_CARTO_NATURE,
        regle: { egal: "natura-2000" },
      },
    ],
  },
  {
    cle: "hettange-grande-reserve-naturelle",
    identifiant: "57323000230066",
    adresse: "1 allée Renevier, 57330 Hettange-Grande, section 23 parcelle 0066",
    raison: "Parcelle en réserve naturelle nationale, classée en zone naturelle au PLU",
    attendus: [
      {
        champ: "zonageEnvironnemental",
        source: SourceEnrichissement.API_CARTO_NATURE,
        regle: { egal: "reserve-naturelle" },
      },
      {
        champ: "zonageReglementaire",
        source: SourceEnrichissement.API_CARTO_GPU,
        regle: { egal: "zone-naturelle-n" },
      },
    ],
  },
  {
    cle: "beaucouze-zone-activite",
    identifiant: "49020000AK0118",
    adresse: "19 rue Georges Morel, 49070 Beaucouzé, parcelle AK 0118",
    raison: "Parcelle d'activité hors de tout zonage environnemental, près d'un réseau de chaleur",
    attendus: [
      {
        champ: "zonageEnvironnemental",
        source: SourceEnrichissement.API_CARTO_NATURE,
        regle: { egal: "hors-zone" },
      },
      {
        champ: "zonageReglementaire",
        source: SourceEnrichissement.API_CARTO_GPU,
        regle: { egal: "zone-urbaine-u-activite" },
      },
      {
        champ: "distanceReseauChaleur",
        source: SourceEnrichissement.FRANCE_CHALEUR_URBAINE,
        regle: { auPlus: 500 },
      },
    ],
  },
];
