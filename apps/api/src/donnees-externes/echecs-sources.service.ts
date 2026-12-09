import { Injectable, Logger } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { EchecsReels, EchecsSourceItem, StatutEchecsSource } from "@mutafriches/shared-types";
import { DatabaseService } from "../shared/database/database.service";

// Seuil et plancher tirés de l'historique 2026 (ADR-0063) : une source saine reste sous 15 %,
// une source cassée dépasse 80 %, et sous 20 appels les échecs structurels font du bruit.
export const FENETRE_ECHECS_HEURES = 24;
export const SEUIL_TAUX_ECHEC = 0.3;
export const PLANCHER_APPELS = 20;

export interface DecompteSource {
  source: string;
  appels: number;
  echecs: number;
}

interface LigneDecompte {
  source: string;
  appels: number | string;
  echecs: number | string;
}

export function classerEchecs(appels: number, echecs: number): StatutEchecsSource {
  if (appels < PLANCHER_APPELS) return "volume-insuffisant";
  return echecs / appels >= SEUIL_TAUX_ECHEC ? "en-echec" : "normal";
}

export function construireEchecsReels(decomptes: DecompteSource[]): EchecsReels {
  const sources: EchecsSourceItem[] = decomptes
    .filter((decompte) => decompte.appels > 0)
    .map((decompte) => ({
      source: decompte.source,
      appels: decompte.appels,
      echecs: decompte.echecs,
      tauxEchec: Math.round((decompte.echecs / decompte.appels) * 1000) / 1000,
      statut: classerEchecs(decompte.appels, decompte.echecs),
    }))
    .sort((a, b) => a.source.localeCompare(b.source, "fr"));

  return {
    fenetreHeures: FENETRE_ECHECS_HEURES,
    seuilTauxEchec: SEUIL_TAUX_ECHEC,
    plancherAppels: PLANCHER_APPELS,
    sources,
  };
}

@Injectable()
export class EchecsSourcesService {
  private readonly logger = new Logger(EchecsSourcesService.name);

  constructor(private readonly database: DatabaseService) {}

  // Ne throw jamais : une lecture en échec ne doit pas faire tomber le relevé des sondes
  async mesurer(): Promise<EchecsReels | null> {
    try {
      // Appels réels seulement : une ligne servie par le cache recopie les sources de l'appel
      // d'origine. La pré-chauffe est gardée, elle appelle vraiment les API et fait le volume.
      // Un nom du type « Cadastre:<identifiant> » est ramené à sa source.
      const result = await this.database.db.execute(sql`
        WITH lignes AS (
          SELECT
            ARRAY(
              SELECT DISTINCT split_part(s, ':', 1)
              FROM jsonb_array_elements_text(sources_echouees) s
            ) AS echouees,
            ARRAY(
              SELECT DISTINCT split_part(s, ':', 1)
              FROM jsonb_array_elements_text(sources_reussies) s
            ) AS reussies
          FROM enrichissements
          WHERE enrichissement_source_id IS NULL
            AND date_enrichissement >= NOW() - make_interval(hours => ${FENETRE_ECHECS_HEURES})
            AND jsonb_typeof(sources_echouees) = 'array'
            AND jsonb_typeof(sources_reussies) = 'array'
        )
        SELECT
          source,
          COUNT(*)::int AS appels,
          (COUNT(*) FILTER (WHERE source = ANY(echouees)))::int AS echecs
        FROM lignes
        CROSS JOIN LATERAL (SELECT DISTINCT nom AS source FROM unnest(echouees || reussies) nom) s
        GROUP BY source
      `);
      const lignes = result as unknown as LigneDecompte[];
      return construireEchecsReels(
        lignes.map((ligne) => ({
          source: ligne.source,
          appels: Number(ligne.appels),
          echecs: Number(ligne.echecs),
        })),
      );
    } catch (error: unknown) {
      const err = error as Error;
      this.logger.warn(`Lecture du taux d'échec des sources échouée : ${err.message}`);
      return null;
    }
  }
}
