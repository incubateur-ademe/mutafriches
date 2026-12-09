#!/usr/bin/env node
// Relève le monitoring des données externes et tient une issue GitHub par source en panne :
// ouverture, rappel, fermeture au retour à la normale (ADR-0062).
// Lancé par .github/workflows/api-monitoring.yml. Sans dépendance : Node 24 suffit.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const DELAI_RAPPEL_JOURS = 7;

const MARQUEUR = "alerte-donnees-externes";
const AUTEUR_ROBOT = "github-actions[bot]";
const DELAI_RELEVE_MS = 120_000;

const LIBELLES = {
  "api-externe": { couleur: "b60205", description: "Source externe en panne (monitoring)" },
  "referentiel-vide": { couleur: "d93f0b", description: "Référentiel importé vide en base" },
  "site-temoin": { couleur: "5319e7", description: "Site témoin dont l'enrichissement a changé" },
};

// --- Lecture du monitoring -------------------------------------------------------------------

// Une réponse 4xx ou un corps au mauvais format ne se rétablit pas seul ; un 5xx, un 408, un
// 429, un délai dépassé ou une erreur réseau peut n'être qu'un incident passager.
export function signatureSonde(api) {
  const statut = api.httpStatus;
  if (statut >= 200 && statut < 300) return "format";
  if (statut >= 400 && statut < 500 && statut !== 408 && statut !== 429) return `http-${statut}`;
  return "indisponible";
}

function dateLisible(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "date inconnue";
  return `${date.toISOString().slice(0, 16).replace("T", " à ")} UTC`;
}

function lienRun(contexte) {
  return contexte.runUrl ? `\n\nRelevé : ${contexte.runUrl}` : "";
}

function tableau(lignes) {
  const corps = lignes.map(([nom, valeur]) => `| ${nom} | ${valeur} |`).join("\n");
  return `| | |\n|---|---|\n${corps}`;
}

function sourceSonde(api, precedent, contexte) {
  const signature = signatureSonde(api);
  const mesurePrecedente = precedent?.apis?.find((a) => a.key === api.key);
  const statut = api.httpStatus ?? "aucune réponse";
  const erreur = api.error ?? "aucun message";
  const details = tableau([
    ["API", api.name],
    ["Statut HTTP", statut],
    ["Erreur", erreur],
    ["URL sondée", `\`${api.healthCheckUrl}\``],
    ["Adapter", `[\`${api.adapterFile}\`](${contexte.depotUrl}/blob/main/${api.adapterFile})`],
    ["Documentation du fournisseur", api.docUrl],
    ["Relevé du", dateLisible(contexte.releveLe)],
    ["Page de suivi", contexte.pageSuivi],
  ]);

  return {
    cle: api.key,
    enPanne: api.status === "down" ? true : api.status === "non-teste" ? null : false,
    signature,
    // Un incident peut-être passager n'ouvre une issue qu'au deuxième relevé en panne
    confirmee: signature !== "indisponible" || mesurePrecedente?.status === "down",
    titre: `API externe en panne : ${api.name}`,
    corps:
      `La sonde \`${api.key}\` du monitoring des APIs externes est en panne en production : ` +
      `l'enrichissement n'obtient plus cette donnée.\n\n${details}\n\n` +
      "**Que faire** : rejouer l'URL sondée, lire la documentation du fournisseur, puis corriger " +
      "l'adapter et sa sonde (`apps/api/src/donnees-externes/api-monitoring.config.ts`). " +
      "Cette issue reçoit un rappel par semaine tant que la panne dure et se ferme seule quand " +
      `la sonde répond de nouveau.${lienRun(contexte)}`,
    resume: api.error ?? `statut HTTP ${statut}`,
    retour: `La sonde répond de nouveau (HTTP ${api.httpStatus}, ${api.responseTimeMs} ms)`,
  };
}

export function domaineSondes(snapshot, precedent, contexte) {
  return {
    type: "sonde",
    libelle: "api-externe",
    sources: snapshot.apis.map((api) => sourceSonde(api, precedent, contexte)),
  };
}

function pourcentage(taux) {
  return `${Math.round(taux * 100)} %`;
}

// Échecs des vrais enrichissements des dernières 24 h : ce qu'une sonde ne voit pas, comme une
// route qui répond mais que l'adapter lit mal (ADR-0063). Null si le relevé ne porte pas la mesure.
export function domaineEchecs(snapshot, precedent, contexte) {
  const mesure = snapshot.echecsReels;
  if (!mesure) return null;
  const veille = new Map((precedent?.echecsReels?.sources ?? []).map((s) => [s.source, s]));
  const regle =
    `au moins ${pourcentage(mesure.seuilTauxEchec)} d'échec sur ${mesure.plancherAppels} ` +
    `enrichissements réels ou plus en ${mesure.fenetreHeures} h, deux relevés de suite`;

  return {
    type: "echecs",
    libelle: "api-externe",
    // Une source sans appel sur la fenêtre n'est pas rétablie pour autant
    garderLesAbsentes: true,
    sources: mesure.sources.map((source) => {
      const bilan = `${source.echecs} échecs sur ${source.appels} enrichissements réels`;
      return {
        cle: source.source,
        enPanne:
          source.statut === "en-echec"
            ? true
            : source.statut === "volume-insuffisant"
              ? null
              : false,
        signature: "taux",
        // Une journée isolée d'échecs est un incident passager : il faut deux relevés de suite
        confirmee: veille.get(source.source)?.statut === "en-echec",
        titre: `Source en échec à l'enrichissement : ${source.source}`,
        corps:
          `En production, les enrichissements réels (hors cache, pré-chauffe comprise) ` +
          `n'obtiennent plus la source \`${source.source}\` : le critère qui en dépend est ` +
          `absent des analyses, ou faux si l'échec est lu comme une absence.\n\n` +
          tableau([
            ["Source", `\`${source.source}\``],
            ["Taux d'échec", `${pourcentage(source.tauxEchec)} (${bilan})`],
            ["Fenêtre", `${mesure.fenetreHeures} h avant le relevé`],
            ["Règle d'alerte", regle],
            ["Relevé du", dateLisible(contexte.releveLe)],
            ["Page de suivi", contexte.pageSuivi],
          ]) +
          "\n\n**Que faire** : retrouver le service qui écrit cette source " +
          "(`SourceEnrichissement`, `apps/api/src/enrichissement/services/shared/enrichissement.types.ts`), " +
          "rejouer l'appel de son adapter sur une parcelle et lire l'erreur. Si les sondes de cette " +
          "API sont au vert, la route répond mais l'adapter la lit mal, ou un quota est épuisé. " +
          "Cette issue reçoit un rappel par semaine et se ferme seule quand le taux repasse sous " +
          `le seuil.${lienRun(contexte)}`,
        resume: `${pourcentage(source.tauxEchec)} d'échec (${bilan})`,
        retour: `Le taux d'échec est revenu à ${pourcentage(source.tauxEchec)} (${bilan})`,
      };
    }),
  };
}

// Parcelles de référence rejouées par les vrais adapters : une valeur qui change alors que la
// source dit avoir répondu, ce que ni la sonde ni le taux d'échec ne voient (ADR-0064)
export function domaineTemoins(resultats, contexte) {
  return {
    type: "temoin",
    libelle: "site-temoin",
    sources: resultats.map((temoin) => {
      const ecarts = temoin.ecarts ?? [];
      const champs = ecarts.map((ecart) => ecart.champ).sort();
      const lignes = ecarts
        .map((e) => `| \`${e.champ}\` | \`${e.source}\` | ${e.attendu} | ${e.obtenu} |`)
        .join("\n");
      return {
        cle: temoin.cle,
        // Source en échec ou enrichissement impossible : la panne relève des autres alertes
        enPanne: temoin.statut === "ecart" ? true : temoin.statut === "conforme" ? false : null,
        signature: champs.join(","),
        confirmee: true,
        titre: `Site témoin en écart : ${temoin.cle}`,
        corps:
          `L'enrichissement du site témoin \`${temoin.cle}\` ne donne plus la valeur attendue ` +
          "en production, alors que la source dit avoir répondu : les analyses des autres sites " +
          "sont probablement faussées de la même façon.\n\n" +
          tableau([
            ["Parcelle", `\`${temoin.identifiant}\` — ${temoin.adresse}`],
            ["Ce qu'elle vérifie", temoin.raison],
            ["Relevé du", dateLisible(contexte.releveLe)],
          ]) +
          `\n\n| Champ | Source | Attendu | Obtenu |\n|---|---|---|---|\n${lignes}\n\n` +
          "**Que faire** : enrichir la parcelle et lire la réponse de la source. Si l'adapter lit " +
          "mal la source (route changée, échec lu comme une absence), le corriger. Si le terrain a " +
          "vraiment changé (plan abrogé, zonage révisé), corriger l'attendu dans " +
          "`apps/api/src/donnees-externes/sites-temoins.config.ts`. Cette issue reçoit un rappel " +
          `par semaine et se ferme seule quand le site redevient conforme.${lienRun(contexte)}`,
        resume: `Toujours en écart sur ${champs.map((c) => `\`${c}\``).join(", ")}`,
        retour: "Le site témoin est de nouveau conforme",
      };
    }),
  };
}

export function domaineImports(statutImports, contexte) {
  return {
    type: "import",
    libelle: "referentiel-vide",
    sources: statutImports.imports.map((item) => ({
      cle: item.key,
      enPanne: item.rowsInDb === 0,
      signature: "vide",
      confirmee: true,
      titre: `Référentiel vide en production : ${item.label}`,
      corps:
        `La table du référentiel \`${item.key}\` ne contient aucune ligne en production : ` +
        `les critères qui en dépendent ne sont plus calculés.\n\n` +
        tableau([
          ["Référentiel", item.label],
          ["Dernier import", item.lastImportAt ? dateLisible(item.lastImportAt) : "jamais"],
          ["Statut du dernier import", item.status],
          ["Source", item.docUrl],
          ["Relevé du", dateLisible(contexte.releveLe)],
          ["Page de suivi", contexte.pageSuivi],
        ]) +
        "\n\n**Que faire** : relancer l'import, qui ne remplit que les tables vides (ADR-0050) :\n\n" +
        '```\nscalingo --app mutafriches --region osc-secnum-fr1 run "pnpm db:import:all"\n```\n\n' +
        `Cette issue se ferme seule quand la table est de nouveau remplie.${lienRun(contexte)}`,
      resume: "La table est toujours vide",
      retour: `Le référentiel contient de nouveau des lignes (${item.rowsInDb})`,
    })),
  };
}

export function domaineReleve(erreur, contexte) {
  return {
    type: "releve",
    libelle: "api-externe",
    sources: [
      {
        cle: contexte.environnement,
        enPanne: erreur !== null,
        signature: "echec",
        confirmee: true,
        titre: "Monitoring des APIs externes : relevé de production impossible",
        corps:
          "Le workflow `api-monitoring.yml` n'a pas pu relever l'état des APIs externes en " +
          `production : aucune panne ne peut être détectée tant que le relevé échoue.\n\n` +
          tableau([
            ["Erreur", erreur],
            ["Route", "`POST /api/donnees-externes/apis/refresh`"],
            ["Relevé du", dateLisible(contexte.releveLe)],
          ]) +
          "\n\n**Que faire** : vérifier que l'API de production répond, puis la variable " +
          "`PROD_API_URL` et le secret `API_REFRESH_TOKEN` du dépôt (identique à celui de " +
          `l'application). Cette issue se ferme seule au prochain relevé réussi.${lienRun(contexte)}`,
        resume: `Le relevé échoue toujours : ${erreur}`,
        retour: "Le relevé de production fonctionne de nouveau",
      },
    ],
  };
}

// --- Issues ----------------------------------------------------------------------------------

function marqueur(etat) {
  return `<!-- ${MARQUEUR} ${JSON.stringify(etat)} -->`;
}

function marqueursDe(texte) {
  const motif = new RegExp(`<!-- ${MARQUEUR} (\\{.*?\\}) -->`, "g");
  return [...(texte ?? "").matchAll(motif)].flatMap((trouve) => {
    try {
      return [JSON.parse(trouve[1])];
    } catch {
      return [];
    }
  });
}

// Identité de l'issue (marqueur du corps) et dernier état notifié (dernier marqueur écrit)
export function lireIssue(issue) {
  const [identite] = marqueursDe(issue.corps);
  if (!identite?.type || !identite?.cle) return null;
  const etats = [identite, ...issue.commentaires.flatMap((c) => marqueursDe(c.corps))];
  return {
    numero: issue.numero,
    type: identite.type,
    cle: identite.cle,
    dernierEtat: etats[etats.length - 1],
  };
}

function joursEntre(debutIso, fin) {
  const jour = (date) => Math.floor(new Date(date).getTime() / 86_400_000);
  return jour(fin) - jour(debutIso);
}

// Décide des écritures à faire, sans en faire aucune : ne touche qu'aux domaines relevés
export function planifier(domaines, issuesOuvertes, maintenant) {
  const actions = [];
  const date = maintenant.toISOString();

  for (const domaine of domaines) {
    const issues = issuesOuvertes.filter((issue) => issue.type === domaine.type);
    const sources = new Map(domaine.sources.map((source) => [source.cle, source]));

    for (const source of domaine.sources) {
      if (source.enPanne !== true) continue;
      const etat = { type: domaine.type, cle: source.cle, signature: source.signature, date };
      const issue = issues.find((i) => i.cle === source.cle);

      if (!issue) {
        if (source.confirmee) {
          actions.push({
            action: "creer",
            cle: source.cle,
            libelle: domaine.libelle,
            titre: source.titre,
            corps: `${source.corps}\n\n${marqueur(etat)}`,
          });
        } else {
          actions.push({ action: "attendre", cle: source.cle, motif: source.resume });
        }
        continue;
      }

      const changement = issue.dernierEtat.signature !== source.signature;
      const anciennete = joursEntre(issue.dernierEtat.date, maintenant);
      if (changement || anciennete >= DELAI_RAPPEL_JOURS) {
        const entete = changement
          ? "La panne a changé de nature"
          : `Toujours en panne, ${anciennete} jours après la dernière note`;
        actions.push({
          action: "commenter",
          cle: source.cle,
          numero: issue.numero,
          corps: `${entete} : ${source.resume}.\n\n${marqueur(etat)}`,
        });
      }
    }

    for (const issue of issues) {
      const source = sources.get(issue.cle);
      if (source ? source.enPanne !== false : domaine.garderLesAbsentes) continue;
      const motif = source
        ? source.retour
        : `La source \`${issue.cle}\` n'est plus surveillée (retirée du registre)`;
      actions.push({
        action: "fermer",
        cle: issue.cle,
        numero: issue.numero,
        corps: `${motif} au relevé du ${dateLisible(date)}. Fermeture automatique.`,
      });
    }
  }

  return actions;
}

export async function appliquer(actions, github) {
  for (const action of actions) {
    if (action.action === "creer") await github.creer(action);
    if (action.action === "commenter") await github.commenter(action.numero, action.corps);
    if (action.action === "fermer") await github.fermer(action.numero, action.corps);
  }
}

export async function synchroniser(domaines, github, maintenant, { dryRun = false } = {}) {
  const libelles = [...new Set(domaines.map((d) => d.libelle))];
  const brutes = await github.issuesOuvertes(libelles);
  const actions = planifier(domaines, brutes.map(lireIssue).filter(Boolean), maintenant);
  if (!dryRun) await appliquer(actions, github);
  return actions;
}

// --- Clients GitHub --------------------------------------------------------------------------

export function clientGitHub({ depot, jeton, apiUrl = "https://api.github.com" }) {
  const appeler = async (methode, chemin, corps) => {
    const reponse = await fetch(`${apiUrl}/repos/${depot}${chemin}`, {
      method: methode,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${jeton}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: corps ? JSON.stringify(corps) : undefined,
    });
    if (!reponse.ok && !(methode === "POST" && chemin === "/labels" && reponse.status === 422)) {
      throw new Error(`GitHub ${methode} ${chemin} : HTTP ${reponse.status}`);
    }
    return reponse.status === 204 ? null : reponse.json();
  };

  const toutesLesPages = async (chemin) => {
    const elements = [];
    for (let page = 1; ; page++) {
      const lot = await appeler(
        "GET",
        `${chemin}${chemin.includes("?") ? "&" : "?"}per_page=100&page=${page}`,
      );
      elements.push(...lot);
      if (lot.length < 100) return elements;
    }
  };

  return {
    async issuesOuvertes(libelles) {
      const issues = new Map();
      for (const libelle of libelles) {
        const lot = await toutesLesPages(
          `/issues?state=open&labels=${encodeURIComponent(libelle)}`,
        );
        for (const issue of lot) {
          if (!issue.pull_request && issue.user?.login === AUTEUR_ROBOT)
            issues.set(issue.number, issue);
        }
      }
      return Promise.all(
        [...issues.values()].map(async (issue) => {
          const commentaires = await toutesLesPages(`/issues/${issue.number}/comments`);
          return {
            numero: issue.number,
            corps: issue.body ?? "",
            // Seules les notes du workflow font foi pour l'état de l'alerte
            commentaires: commentaires
              .filter((c) => c.user?.login === AUTEUR_ROBOT)
              .map((c) => ({ corps: c.body ?? "" })),
          };
        }),
      );
    },
    async creer({ libelle, titre, corps }) {
      const definition = LIBELLES[libelle] ?? { couleur: "ededed", description: "Alerte de test" };
      await appeler("POST", "/labels", {
        name: libelle,
        color: definition.couleur,
        description: definition.description,
      });
      await appeler("POST", "/issues", { title: titre, body: corps, labels: [libelle] });
    },
    async commenter(numero, corps) {
      await appeler("POST", `/issues/${numero}/comments`, { body: corps });
    },
    async fermer(numero, corps) {
      await appeler("POST", `/issues/${numero}/comments`, { body: corps });
      await appeler("PATCH", `/issues/${numero}`, { state: "closed", state_reason: "completed" });
    },
  };
}

// Faux GitHub tenu dans un fichier JSON : sert aux tests et à rejouer un scénario en local
export function clientLocal(fichier) {
  const lire = () =>
    fichier && existsSync(fichier) ? JSON.parse(readFileSync(fichier, "utf-8")) : { issues: [] };
  const etat = lire();
  const ecrire = () => fichier && writeFileSync(fichier, `${JSON.stringify(etat, null, 2)}\n`);
  const trouver = (numero) => etat.issues.find((issue) => issue.numero === numero);

  return {
    etat,
    async issuesOuvertes(libelles) {
      return etat.issues.filter((issue) => issue.ouverte && libelles.includes(issue.libelle));
    },
    async creer({ libelle, titre, corps }) {
      const numero = etat.issues.length + 1;
      etat.issues.push({ numero, libelle, titre, corps, ouverte: true, commentaires: [] });
      ecrire();
    },
    async commenter(numero, corps) {
      trouver(numero).commentaires.push({ corps });
      ecrire();
    },
    async fermer(numero, corps) {
      trouver(numero).commentaires.push({ corps });
      trouver(numero).ouverte = false;
      ecrire();
    },
  };
}

// --- Relevé auprès de l'API Mutafriches ------------------------------------------------------

async function lireJson(url, options = {}) {
  const reponse = await fetch(url, { ...options, signal: AbortSignal.timeout(DELAI_RELEVE_MS) });
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
  return reponse.json();
}

async function relever(apiUrl, jeton) {
  const base = `${apiUrl.replace(/\/$/, "")}/api/donnees-externes`;
  // Le snapshot de la veille confirme ou non une panne peut-être passagère
  const precedent = await lireJson(`${base}/apis`).catch(() => null);
  let snapshot = null;
  let erreur = null;
  try {
    snapshot = await lireJson(`${base}/apis/refresh`, {
      method: "POST",
      headers: { "X-Refresh-Token": jeton, "Content-Type": "application/json" },
    });
  } catch (cause) {
    const code = cause?.cause?.code;
    erreur = `${cause instanceof Error ? cause.message : "erreur inconnue"}${code ? ` (${code})` : ""}`;
  }
  const imports = await lireJson(`${base}/imports`).catch(() => null);
  return { precedent, snapshot, erreur, imports };
}

// Un témoin à la fois : un enrichissement complet prend 5 à 15 s, le routeur coupe à 30 s
async function releverTemoins(apiUrl, jeton) {
  const base = `${apiUrl.replace(/\/$/, "")}/api/donnees-externes/sites-temoins`;
  const temoins = await lireJson(base);
  const resultats = [];
  for (const temoin of temoins) {
    try {
      resultats.push(
        await lireJson(`${base}/${encodeURIComponent(temoin.cle)}/verification`, {
          method: "POST",
          headers: { "X-Refresh-Token": jeton, "Content-Type": "application/json" },
        }),
      );
    } catch (cause) {
      const erreur = cause instanceof Error ? cause.message : "erreur inconnue";
      resultats.push({ ...temoin, statut: "indetermine", ecarts: [], sourcesEnEchec: [], erreur });
    }
  }
  return resultats;
}

// Sonde fictive pour éprouver le workflow sur GitHub sans toucher aux vraies issues
function releveDeScenario(scenario) {
  const enPanne = scenario === "panne";
  const sonde = {
    key: "sonde-de-test",
    name: "Sonde de test (scénario du workflow)",
    healthCheckUrl: "https://exemple.invalid/route-retiree",
    adapterFile: ".github/scripts/alertes-donnees-externes.mjs",
    docUrl: "https://exemple.invalid/doc",
    status: enPanne ? "down" : "up",
    httpStatus: enPanne ? 404 : 200,
    responseTimeMs: 120,
    error: enPanne ? "Route introuvable ou sans résultat (HTTP 404)" : null,
  };
  return { precedent: null, snapshot: { apis: [sonde] }, erreur: null, imports: null };
}

// --- Ligne de commande -----------------------------------------------------------------------

function lireOptions(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const nom = argv[i].replace(/^--/, "");
    const suivant = argv[i + 1];
    if (suivant === undefined || suivant.startsWith("--")) options[nom] = true;
    else options[nom] = argv[++i];
  }
  return options;
}

function fichierJson(chemin) {
  return chemin ? JSON.parse(readFileSync(chemin, "utf-8")) : null;
}

function journal(action) {
  const cible = action.numero ? ` #${action.numero}` : "";
  const detail = action.titre ?? action.motif ?? action.corps.split("\n")[0];
  console.log(`  ${action.action}${cible} [${action.cle}] ${detail}`);
}

async function main() {
  const options = lireOptions(process.argv.slice(2));
  const env = process.env;
  const maintenant = options.date ? new Date(options.date) : new Date();
  const scenario = ["panne", "retablissement"].includes(options.scenario) ? options.scenario : null;
  const depot = env.GITHUB_REPOSITORY ?? "incubateur-ademe/mutafriches";
  const contexte = {
    environnement: options.environnement ?? "production",
    releveLe: maintenant.toISOString(),
    pageSuivi: env.PAGE_SUIVI_URL ?? "https://mutafriches.beta.gouv.fr/donnees-utilisees",
    depotUrl: `${env.GITHUB_SERVER_URL ?? "https://github.com"}/${depot}`,
    runUrl: env.GITHUB_RUN_ID
      ? `${env.GITHUB_SERVER_URL}/${depot}/actions/runs/${env.GITHUB_RUN_ID}`
      : null,
  };

  let releve;
  if (scenario) {
    releve = releveDeScenario(scenario);
  } else if (options.snapshot) {
    releve = {
      snapshot: fichierJson(options.snapshot),
      precedent: fichierJson(options.precedent),
      imports: fichierJson(options.imports),
      temoins: typeof options.temoins === "string" ? fichierJson(options.temoins) : null,
      erreur: null,
    };
  } else {
    if (!env.API_URL) {
      console.log(`URL de l'API non configurée pour ${contexte.environnement} : rien à relever`);
      return;
    }
    if (!env.REFRESH_TOKEN) throw new Error("Secret API_REFRESH_TOKEN non configuré");
    releve = await relever(env.API_URL, env.REFRESH_TOKEN);
    if (options.temoins && releve.snapshot) {
      releve.temoins = await releverTemoins(env.API_URL, env.REFRESH_TOKEN).catch((cause) => {
        console.log(`::warning::Relevé des sites témoins impossible : ${cause?.message ?? cause}`);
        return null;
      });
    }
  }

  const { snapshot, precedent, imports, erreur } = releve;
  const temoins = releve.temoins ?? null;
  if (snapshot) {
    const enPanne = snapshot.apis.filter((api) => api.status === "down");
    console.log(
      `Relevé ${contexte.environnement} : ${snapshot.apis.length} sondes, ${enPanne.length} en panne`,
    );
    for (const api of enPanne) {
      console.log(`::warning::${api.name} en panne : ${api.error ?? "aucun message"}`);
    }
    const enEchec = (snapshot.echecsReels?.sources ?? []).filter((s) => s.statut === "en-echec");
    for (const source of enEchec) {
      console.log(
        `::warning::${source.source} en échec à l'enrichissement : ` +
          `${source.echecs} sur ${source.appels} appels réels`,
      );
    }
  } else {
    console.log(`::error::Relevé ${contexte.environnement} impossible : ${erreur}`);
  }
  if (temoins) {
    const compte = (statut) => temoins.filter((t) => t.statut === statut).length;
    console.log(
      `Sites témoins : ${temoins.length} rejoués, ${compte("ecart")} en écart, ` +
        `${compte("indetermine")} indéterminés`,
    );
    for (const temoin of temoins.filter((t) => t.statut !== "conforme")) {
      const detail =
        temoin.statut === "ecart"
          ? temoin.ecarts.map((e) => `${e.champ} = ${e.obtenu}, attendu ${e.attendu}`).join(" ; ")
          : (temoin.erreur ?? `sources en échec : ${temoin.sourcesEnEchec.join(", ")}`);
      console.log(`::warning::Site témoin ${temoin.cle} ${temoin.statut} : ${detail}`);
    }
  }

  if (options.issues) {
    // Un scénario de test écrit sous d'autres libellés et titres : il ne croise jamais une vraie alerte
    const marque = (domaine) =>
      scenario
        ? {
            ...domaine,
            libelle: `${domaine.libelle}-test`,
            sources: domaine.sources.map((s) => ({ ...s, titre: `[TEST] ${s.titre}` })),
          }
        : domaine;
    const domaines = [
      ...(scenario ? [] : [domaineReleve(erreur, contexte)]),
      ...(snapshot ? [domaineSondes(snapshot, precedent, contexte)] : []),
      ...(snapshot ? [domaineEchecs(snapshot, precedent, contexte)].filter(Boolean) : []),
      ...(imports ? [domaineImports(imports, contexte)] : []),
      ...(temoins ? [domaineTemoins(temoins, contexte)] : []),
    ].map(marque);

    const github = options["github-local"]
      ? clientLocal(options["github-local"])
      : env.GITHUB_TOKEN
        ? clientGitHub({ depot, jeton: env.GITHUB_TOKEN })
        : null;
    if (!github) throw new Error("GITHUB_TOKEN absent : passer --github-local pour simuler");

    const dryRun = Boolean(options["dry-run"]);
    const actions = await synchroniser(domaines, github, maintenant, { dryRun });
    console.log(
      `Issues${dryRun ? " (simulation, rien n'est écrit)" : ""} : ${actions.length} action(s)`,
    );
    actions.forEach(journal);
  }

  // Un relevé impossible reste un échec visible du job, en plus de son issue
  if (!snapshot) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((erreur) => {
    console.error(`::error::${erreur instanceof Error ? erreur.message : erreur}`);
    process.exitCode = 1;
  });
}
