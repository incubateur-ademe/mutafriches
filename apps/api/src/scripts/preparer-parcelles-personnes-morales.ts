/* eslint-disable no-console */
/**
 * Prépare le référentiel commité des parcelles des personnes morales à partir des archives DGFiP.
 *
 * Usage (depuis la racine du monorepo, après `pnpm --filter api build:nest`) :
 *   pnpm data:parcelles-personnes-morales:preparer <archive.zip> [<archive.zip> ...] [--partiel]
 *
 * Prérequis : `unzip` dans le PATH. Les trois archives « Fichiers des parcelles (situation AAAA) »
 * (~420 Mo, ~4 Go décompressés) se téléchargent à la main, une fois par an, sur
 * https://www.data.gouv.fr/datasets/fichiers-des-locaux-et-des-parcelles-des-personnes-morales
 *
 * Ne garde, par parcelle, que la catégorie de son propriétaire (ni dénomination ni SIREN) et
 * écrit `src/scripts/data/parcelles-personnes-morales.txt.gz`. Cf. ADR-0063.
 */

import { execFileSync, spawn } from "child_process";
import { readFileSync, writeFileSync } from "fs";
import * as path from "path";
import { createInterface } from "readline";
import { gunzipSync, gzipSync } from "zlib";
import {
  AgregateurDepartement,
  BilanDepartement,
  verifierEnTete,
} from "./parcelles-personnes-morales/fichier-dgfip";
import { serialiserReferentiel } from "./parcelles-personnes-morales/referentiel.format";

// Écrit dans les sources, pas dans dist : c'est le fichier commité (dist/src/scripts -> src/scripts)
const SORTIE = path.resolve(
  __dirname,
  "../../../src/scripts/data/parcelles-personnes-morales.txt.gz",
);

// PM_26_NB_490.csv : millésime sur 2 chiffres, département sur 3 caractères
const FICHIER_DEPARTEMENT = /PM_(\d{2})_NB_([0-9AB]{3})\.csv$/i;
// Au-delà, le découpage en colonnes n'est plus fiable
const PART_MAX_LIGNES_REJETEES = 0.001;

interface FichierDepartement {
  archive: string;
  nom: string;
  millesime: number;
  departement: string;
}

function listerFichiers(archive: string): FichierDepartement[] {
  const sortie = execFileSync("unzip", ["-Z1", archive], { maxBuffer: 16 * 1024 * 1024 });

  return sortie
    .toString("latin1")
    .split("\n")
    .flatMap((nom): FichierDepartement[] => {
      const trouve = FICHIER_DEPARTEMENT.exec(nom.trim());
      return trouve
        ? [
            {
              archive,
              nom: path.basename(trouve[0]),
              millesime: 2000 + Number(trouve[1]),
              departement: trouve[2].toUpperCase(),
            },
          ]
        : [];
    });
}

// Un fichier à la fois, lu en flux : les 4 Go décompressés ne passent jamais en mémoire
async function lireDepartement(fichier: FichierDepartement): Promise<{
  communes: Map<string, string>;
  bilan: BilanDepartement;
}> {
  // Motif plutôt que chemin exact : le dossier de l'archive porte des accents mal décodés
  const unzip = spawn("unzip", ["-p", fichier.archive, `*${fichier.nom}`], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  const fin = new Promise<void>((resolve, reject) => {
    unzip.on("error", reject);
    unzip.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`unzip a échoué (code ${String(code)})`)),
    );
  });

  const agregateur = new AgregateurDepartement();
  let premiere = true;
  for await (const ligne of createInterface({ input: unzip.stdout, crlfDelay: Infinity })) {
    if (premiere) {
      verifierEnTete(ligne);
      premiere = false;
      continue;
    }
    agregateur.ajouter(ligne);
  }
  await fin;

  const resultat = agregateur.terminer();
  const { lignes, lignesRejetees } = resultat.bilan;
  if (lignes === 0 || lignesRejetees > lignes * PART_MAX_LIGNES_REJETEES) {
    throw new Error(`${fichier.nom} : ${lignesRejetees} lignes rejetées sur ${lignes}`);
  }
  return resultat;
}

// Lecture directe plutôt que existsSync puis readFileSync : pas de fenêtre entre test et lecture
function lireVersionCommitee(): string | null {
  try {
    return gunzipSync(readFileSync(SORTIE)).toString("utf-8");
  } catch (error: unknown) {
    if ((error as { code?: string }).code === "ENOENT") return null;
    throw error;
  }
}

async function preparer(archives: string[], partiel: boolean): Promise<void> {
  const fichiers = archives
    .flatMap((archive) => listerFichiers(archive))
    .sort((a, b) => a.departement.localeCompare(b.departement));

  const millesimes = new Set(fichiers.map((f) => f.millesime));
  const departements = new Set(fichiers.map((f) => f.departement));
  if (fichiers.length === 0 || millesimes.size !== 1 || departements.size !== fichiers.length) {
    throw new Error(
      `Archives incohérentes : ${fichiers.length} fichiers départementaux, ` +
        `${departements.size} départements, millésimes ${[...millesimes].join(", ") || "aucun"}`,
    );
  }
  const millesime = fichiers[0].millesime;
  console.log(`Millésime ${millesime}, ${fichiers.length} fichiers départementaux`);

  const communes = new Map<string, string>();
  const total: BilanDepartement = {
    lignes: 0,
    lignesRejetees: 0,
    parcelles: 0,
    parcellesEcartees: 0,
  };

  for (const fichier of fichiers) {
    const { communes: lues, bilan } = await lireDepartement(fichier);
    for (const [cle, contenu] of lues) {
      if (communes.has(cle)) {
        throw new Error(`Commune ${cle} présente dans deux fichiers (${fichier.nom})`);
      }
      communes.set(cle, contenu);
    }
    total.lignes += bilan.lignes;
    total.lignesRejetees += bilan.lignesRejetees;
    total.parcelles += bilan.parcelles;
    total.parcellesEcartees += bilan.parcellesEcartees;
    console.log(
      `  ${fichier.departement} : ${bilan.parcelles} parcelles, ${lues.size} communes` +
        (bilan.lignesRejetees > 0 ? `, ${bilan.lignesRejetees} lignes rejetées` : ""),
    );
  }

  console.log("-".repeat(60));
  console.log(`Lignes lues : ${total.lignes} (${total.lignesRejetees} rejetées)`);
  console.log(`Parcelles : ${total.parcelles}, dans ${communes.size} communes`);
  console.log(`Parcelles écartées, sans personne morale propriétaire : ${total.parcellesEcartees}`);

  const contenu = serialiserReferentiel(communes, millesime, fichiers.length, { partiel });
  if (lireVersionCommitee() === contenu) {
    console.log("\nAucun changement par rapport à la version commitée : fichier non réécrit.");
    return;
  }

  const gz = gzipSync(contenu, { level: 9 });
  writeFileSync(SORTIE, gz);
  console.log(`\nÉcrit : ${SORTIE} (${(gz.length / 1e6).toFixed(1)} Mo)`);
}

const options = process.argv.slice(2);
const chemins = options.filter((option) => !option.startsWith("--"));
if (chemins.length === 0) {
  console.error(
    "Usage : pnpm data:parcelles-personnes-morales:preparer <archive.zip> [<archive.zip> ...] [--partiel]",
  );
  process.exit(1);
}

// Via `pnpm --filter api`, le cwd devient apps/api : on résout depuis le dossier d'appel.
const racine = process.env.INIT_CWD ?? process.cwd();
preparer(
  chemins.map((chemin) => path.resolve(racine, chemin)),
  options.includes("--partiel"),
).catch((error: unknown) => {
  console.error("\nErreur :", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
