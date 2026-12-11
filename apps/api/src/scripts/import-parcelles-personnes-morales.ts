/* eslint-disable no-console */
/**
 * Script d'import des parcelles des personnes morales (DGFiP).
 *
 * Usage (depuis la racine du monorepo) :
 *   pnpm db:parcelles-personnes-morales:import [--partiel]
 *
 * Source : https://www.data.gouv.fr/datasets/fichiers-des-locaux-et-des-parcelles-des-personnes-morales
 *
 * Lit le fichier compressé commité `data/parcelles-personnes-morales.txt.gz`, produit par
 * `pnpm data:parcelles-personnes-morales:preparer` à partir des archives DGFiP téléchargées à
 * la main. Rafraîchissement annuel, cf. ADR-0063.
 *
 * Comportement :
 *   - Valide l'intégralité du fichier AVANT de vider la table
 *   - Remplace le contenu de raw_parcelles_personnes_morales dans une transaction (idempotent)
 *   - Log la progression dans raw_imports_log
 */

import { readFileSync } from "fs";
import * as path from "path";
import { gunzipSync } from "zlib";
import { drizzle } from "drizzle-orm/postgres-js";
import { sql, SQL } from "drizzle-orm";
import postgres from "postgres";
import { getAppConfig } from "../config";
import {
  CommuneReferentiel,
  lireReferentiel,
} from "./parcelles-personnes-morales/referentiel.format";

const FICHIER = path.resolve(__dirname, "./data/parcelles-personnes-morales.txt.gz");

const BATCH_SIZE = 500;
const DATASET_NAME = "parcelles-personnes-morales";

interface Executeur {
  execute(requete: SQL): Promise<unknown>;
}

async function insererBatch(
  db: Executeur,
  batch: CommuneReferentiel[],
  millesime: number,
): Promise<void> {
  if (batch.length === 0) return;

  const valeurs: SQL[] = batch.map(
    (commune) => sql`(${commune.cleCommune}, ${commune.parcelles}, ${millesime})`,
  );

  await db.execute(sql`
    INSERT INTO raw_parcelles_personnes_morales (cle_commune, parcelles, millesime)
    VALUES ${sql.join(valeurs, sql`, `)}
  `);
}

async function importer(partiel: boolean): Promise<void> {
  console.log("=".repeat(60));
  console.log("Import des parcelles des personnes morales (DGFiP) en base de données");
  console.log("=".repeat(60));
  console.log(`Source : ${FICHIER}`);
  console.log("-".repeat(60));

  console.log("\nLecture du fichier...");
  // Validation complète avant toute écriture : on ne vide la table que si le fichier tient.
  const { enTete, communes } = lireReferentiel(
    gunzipSync(readFileSync(FICHIER)).toString("utf-8"),
    {
      partiel,
    },
  );
  console.log(
    `Fichier lu : millésime ${enTete.millesime}, ${enTete.communes} communes, ` +
      `${enTete.parcelles} parcelles`,
  );

  const client = postgres(getAppConfig().database);
  const db = drizzle(client);
  const debut = Date.now();
  let importees = 0;

  const logResult = await db.execute<{ id: number }>(sql`
    INSERT INTO raw_imports_log (dataset_name, source_path)
    VALUES (${DATASET_NAME}, ${FICHIER})
    RETURNING id
  `);
  const logId = (logResult as unknown as Array<{ id: number }>)[0].id;
  console.log(`Log import créé : id=${logId}`);

  try {
    // Transaction : l'enrichissement ne doit jamais lire une table vidée à moitié remplie.
    await db.transaction(async (tx) => {
      console.log("Vidage de la table raw_parcelles_personnes_morales...");
      await tx.execute(sql`TRUNCATE TABLE raw_parcelles_personnes_morales`);

      console.log("Début de l'import...\n");
      for (let i = 0; i < communes.length; i += BATCH_SIZE) {
        const batch = communes.slice(i, i + BATCH_SIZE);
        await insererBatch(tx, batch, enTete.millesime);
        importees += batch.length;
        process.stdout.write(`\rProgression : ${importees}/${communes.length} communes importées`);
      }
      process.stdout.write("\n");
    });

    const duree = (Date.now() - debut) / 1000;
    await db.execute(sql`
      UPDATE raw_imports_log
      SET finished_at = NOW(),
          status = 'success',
          rows_imported = ${importees},
          rows_total = ${communes.length}
      WHERE id = ${logId}
    `);

    console.log("-".repeat(60));
    console.log("TERMINÉ !");
    console.log("-".repeat(60));
    console.log(`${importees} communes importées (${enTete.parcelles} parcelles)`);
    console.log(`Durée : ${duree.toFixed(1)}s`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.execute(sql`
      UPDATE raw_imports_log
      SET finished_at = NOW(),
          status = 'failed',
          rows_imported = ${importees},
          rows_total = ${communes.length},
          error_message = ${message}
      WHERE id = ${logId}
    `);
    throw error;
  } finally {
    await client.end();
    console.log("Connexion base de données fermée");
  }
}

importer(process.argv.includes("--partiel")).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("\nErreur :", message);
  const cause = (error as { cause?: { message?: string } })?.cause;
  if (cause?.message) {
    console.error("  cause :", cause.message);
  }
  process.exit(1);
});
