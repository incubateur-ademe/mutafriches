import { pgTable, varchar, text, integer, timestamp } from "drizzle-orm/pg-core";

/**
 * Table raw_parcelles_personnes_morales : catégorie de propriétaire des parcelles détenues par
 * une personne morale (DGFiP), une ligne par commune.
 *
 * Source : « Fichiers des parcelles des personnes morales », importée en local via
 * `pnpm db:parcelles-personnes-morales:import` (fichier commité, préparé par
 * `pnpm data:parcelles-personnes-morales:preparer`).
 * https://www.data.gouv.fr/datasets/fichiers-des-locaux-et-des-parcelles-des-personnes-morales
 *
 * Une ligne par parcelle (~18 millions) triplerait la base : les parcelles d'une commune sont
 * encodées dans un seul texte, décodé par `parcelles-personnes-morales.codec.ts` (ADR-0063).
 * Ni dénomination ni SIREN ne sont conservés.
 */
export const rawParcellesPersonnesMorales = pgTable("raw_parcelles_personnes_morales", {
  /** Département + commune ; code d'arrondissement à Paris, Lyon et Marseille */
  cleCommune: varchar("cle_commune", { length: 5 }).primaryKey(),

  /** Parcelles de la commune et leur catégorie de propriétaire, encodées */
  parcelles: text("parcelles").notNull(),

  /** Année de la situation au 1er janvier décrite par le fichier DGFiP */
  millesime: integer("millesime").notNull(),

  /** Date d'import dans la base */
  importedAt: timestamp("imported_at").defaultNow().notNull(),
});

export type RawParcellesPersonnesMorales = typeof rawParcellesPersonnesMorales.$inferSelect;
export type NewRawParcellesPersonnesMorales = typeof rawParcellesPersonnesMorales.$inferInsert;
