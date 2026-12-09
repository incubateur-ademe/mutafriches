import { Injectable, Logger } from "@nestjs/common";
import { EnrichissementService } from "../enrichissement/services/enrichissement.service";
import { SITES_TEMOINS, type RegleAttendu, type SiteTemoin } from "./sites-temoins.config";

// "indetermine" : la source d'un attendu a échoué ou l'enrichissement n'a pas abouti. La panne
// elle-même relève des sondes et du taux d'échec (ADR-0062, ADR-0063).
export type StatutTemoin = "conforme" | "ecart" | "indetermine";

export interface EcartTemoin {
  champ: string;
  source: string;
  attendu: string;
  obtenu: string;
}

export interface ResultatTemoin {
  cle: string;
  identifiant: string;
  adresse: string;
  raison: string;
  statut: StatutTemoin;
  ecarts: EcartTemoin[];
  /** Sources d'un attendu en échec à ce passage : leurs champs n'ont pas été jugés */
  sourcesEnEchec: string[];
  erreur: string | null;
  verifieLe: string;
  dureeMs: number;
}

const LONGUEUR_MAX_VALEUR = 120;

function lire(donnees: unknown, chemin: string): unknown {
  return chemin.split(".").reduce<unknown>((valeur, cle) => {
    if (typeof valeur !== "object" || valeur === null) return undefined;
    return (valeur as Record<string, unknown>)[cle];
  }, donnees);
}

function respecte(regle: RegleAttendu, valeur: unknown): boolean {
  if ("egal" in regle) return valeur === regle.egal;
  if ("contient" in regle) return Array.isArray(valeur) && valeur.includes(regle.contient);
  return typeof valeur === "number" && valeur <= regle.auPlus;
}

function decrireRegle(regle: RegleAttendu): string {
  if ("egal" in regle) return JSON.stringify(regle.egal);
  if ("contient" in regle) return `liste contenant ${JSON.stringify(regle.contient)}`;
  return `au plus ${regle.auPlus}`;
}

function decrireValeur(valeur: unknown): string {
  if (valeur === undefined) return "champ absent";
  const texte = JSON.stringify(valeur);
  return texte.length > LONGUEUR_MAX_VALEUR ? `${texte.slice(0, LONGUEUR_MAX_VALEUR)}…` : texte;
}

// Compare un enrichissement aux attendus du témoin, sans juger un champ dont la source a échoué
export function comparerTemoin(
  temoin: SiteTemoin,
  donnees: { sourcesEchouees?: string[] },
): Pick<ResultatTemoin, "statut" | "ecarts" | "sourcesEnEchec"> {
  const echouees = new Set((donnees.sourcesEchouees ?? []).map((nom) => nom.split(":")[0]));
  const ecarts: EcartTemoin[] = [];
  const sourcesEnEchec = new Set<string>();

  for (const attendu of temoin.attendus) {
    if (echouees.has(attendu.source)) {
      sourcesEnEchec.add(attendu.source);
      continue;
    }
    const valeur = lire(donnees, attendu.champ);
    if (!respecte(attendu.regle, valeur)) {
      ecarts.push({
        champ: attendu.champ,
        source: attendu.source,
        attendu: decrireRegle(attendu.regle),
        obtenu: decrireValeur(valeur),
      });
    }
  }

  const statut: StatutTemoin =
    ecarts.length > 0 ? "ecart" : sourcesEnEchec.size > 0 ? "indetermine" : "conforme";
  return { statut, ecarts, sourcesEnEchec: [...sourcesEnEchec] };
}

@Injectable()
export class SitesTemoinsService {
  private readonly logger = new Logger(SitesTemoinsService.name);

  constructor(private readonly enrichissementService: EnrichissementService) {}

  lister(): readonly SiteTemoin[] {
    return SITES_TEMOINS;
  }

  // Rejoue le vrai enrichissement du témoin, sans cache ni journalisation. Null si clé inconnue.
  async verifier(cle: string): Promise<ResultatTemoin | null> {
    const temoin = SITES_TEMOINS.find((site) => site.cle === cle);
    if (!temoin) return null;

    const debut = Date.now();
    const base = {
      cle: temoin.cle,
      identifiant: temoin.identifiant,
      adresse: temoin.adresse,
      raison: temoin.raison,
      verifieLe: new Date(debut).toISOString(),
    };

    try {
      const donnees = await this.enrichissementService.enrichirSansTrace(temoin.identifiant);
      const comparaison = comparerTemoin(temoin, donnees);
      if (comparaison.statut !== "conforme") {
        this.logger.warn(`Site témoin ${cle} : ${comparaison.statut}`);
      }
      return { ...base, ...comparaison, erreur: null, dureeMs: Date.now() - debut };
    } catch (error: unknown) {
      const err = error as Error;
      this.logger.warn(`Site témoin ${cle} : enrichissement impossible (${err.message})`);
      return {
        ...base,
        statut: "indetermine",
        ecarts: [],
        sourcesEnEchec: [],
        erreur: "Enrichissement impossible",
        dureeMs: Date.now() - debut,
      };
    }
  }
}
