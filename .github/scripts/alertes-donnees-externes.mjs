#!/usr/bin/env node
// Relève le monitoring des données externes et tient une issue GitHub par source en panne :
// ouverture à la panne, fermeture au retour à la normale (ADR-0062).
// Lancé par .github/workflows/api-monitoring.yml. Sans dépendance : Node 24 suffit.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const MARQUEUR = "alerte-donnees-externes";
const AUTEUR_ROBOT = "github-actions[bot]";
const DELAI_RELEVE_MS = 120_000;

const LIBELLES = {
  "api-externe": { couleur: "b60205", description: "Source externe en panne (monitoring)" },
  "referentiel-vide": { couleur: "d93f0b", description: "Référentiel importé vide en base" },
};

// --- Lecture du monitoring -------------------------------------------------------------------

// Une réponse 4xx ou un corps au mauvais format ne se rétablit pas seul ; un 5xx, un 408, un
// 429, un délai dépassé ou une erreur réseau peut n'être qu'un incident passager.
export function estPanneDurable(api) {
  const statut = api.httpStatus;
  if (statut >= 200 && statut < 300) return true;
  return statut >= 400 && statut < 500 && statut !== 408 && statut !== 429;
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
    // Seul un statut mesuré conclut : tout autre (non testé, absent) laisse l'issue en l'état
    enPanne: api.status === "down" ? true : ["up", "slow"].includes(api.status) ? false : null,
    // Un incident peut-être passager n'ouvre une issue qu'au deuxième relevé en panne
    confirmee: estPanneDurable(api) || mesurePrecedente?.status === "down",
    titre: `API externe en panne : ${api.name}`,
    corps:
      `La sonde \`${api.key}\` du monitoring des APIs externes est en panne en production : ` +
      `l'enrichissement n'obtient plus cette donnée.\n\n${details}\n\n` +
      "**Que faire** : rejouer l'URL sondée, lire la documentation du fournisseur, puis corriger " +
      "l'adapter et sa sonde (`apps/api/src/donnees-externes/api-monitoring.config.ts`). " +
      `Cette issue se ferme seule quand la sonde répond de nouveau.${lienRun(contexte)}`,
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

export function domaineImports(statutImports, contexte) {
  return {
    type: "import",
    libelle: "referentiel-vide",
    sources: statutImports.imports.map((item) => ({
      cle: item.key,
      enPanne: item.rowsInDb === 0,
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
      resume: "La table est vide",
      retour: `Le référentiel contient de nouveau des lignes (${item.rowsInDb})`,
    })),
  };
}

// `echecs` : les routes du relevé qui n'ont pas répondu, `[{ route, erreur }]`
export function domaineReleve(echecs, contexte) {
  const resume = echecs.map((echec) => `${echec.route} : ${echec.erreur}`).join(" ; ");
  return {
    type: "releve",
    libelle: "api-externe",
    sources: [
      {
        cle: contexte.environnement,
        enPanne: echecs.length > 0,
        confirmee: true,
        titre: "Monitoring des sources externes : relevé de production impossible",
        corps:
          "Le workflow `api-monitoring.yml` n'a pas pu relever l'état des sources externes en " +
          `production : aucune panne ne peut être détectée sur ce qui n'a pas été relevé.\n\n` +
          tableau([
            ...echecs.map((echec) => [`\`${echec.route}\``, echec.erreur]),
            ["Relevé du", dateLisible(contexte.releveLe)],
          ]) +
          "\n\n**Que faire** : vérifier que l'API de production répond, puis la variable " +
          "`PROD_API_URL` et le secret `API_REFRESH_TOKEN` du dépôt (identique à celui de " +
          `l'application). Cette issue se ferme seule au prochain relevé réussi.${lienRun(contexte)}`,
        resume: `Le relevé échoue : ${resume}`,
        retour: "Le relevé de production fonctionne de nouveau",
      },
    ],
  };
}

// --- Issues ----------------------------------------------------------------------------------

// Identité de l'alerte, cachée à la fin du corps de l'issue : c'est elle qui évite les doublons
function marqueur(identite) {
  return `<!-- ${MARQUEUR} ${JSON.stringify(identite)} -->`;
}

export function lireIssue(issue) {
  const trouve = new RegExp(`<!-- ${MARQUEUR} (\\{.*?\\}) -->`).exec(issue.corps ?? "");
  if (!trouve) return null;
  try {
    const identite = JSON.parse(trouve[1]);
    if (!identite?.type || !identite?.cle) return null;
    return { numero: issue.numero, type: identite.type, cle: identite.cle };
  } catch {
    return null;
  }
}

// Décide des écritures à faire, sans en faire aucune : ne touche qu'aux domaines relevés
export function planifier(domaines, issuesOuvertes, maintenant) {
  const actions = [];

  for (const domaine of domaines) {
    const issues = issuesOuvertes.filter((issue) => issue.type === domaine.type);
    const sources = new Map(domaine.sources.map((source) => [source.cle, source]));

    for (const source of domaine.sources) {
      if (source.enPanne !== true || issues.some((issue) => issue.cle === source.cle)) continue;
      if (!source.confirmee) {
        actions.push({ action: "attendre", cle: source.cle, motif: source.resume });
        continue;
      }
      actions.push({
        action: "creer",
        cle: source.cle,
        libelle: domaine.libelle,
        titre: source.titre,
        corps: `${source.corps}\n\n${marqueur({ type: domaine.type, cle: source.cle })}`,
      });
    }

    for (const issue of issues) {
      const source = sources.get(issue.cle);
      if (source && source.enPanne !== false) continue;
      const motif = source
        ? source.retour
        : `La source \`${issue.cle}\` n'est plus surveillée (retirée du registre)`;
      actions.push({
        action: "fermer",
        cle: issue.cle,
        numero: issue.numero,
        corps: `${motif} au relevé du ${dateLisible(maintenant.toISOString())}. Fermeture automatique.`,
      });
    }
  }

  return actions;
}

export async function appliquer(actions, github) {
  for (const action of actions) {
    if (action.action === "creer") await github.creer(action);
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
      return [...issues.values()].map((issue) => ({
        numero: issue.number,
        corps: issue.body ?? "",
      }));
    },
    async creer({ libelle, titre, corps }) {
      const definition = LIBELLES[libelle];
      await appeler("POST", "/labels", {
        name: libelle,
        color: definition.couleur,
        description: definition.description,
      });
      await appeler("POST", "/issues", { title: titre, body: corps, labels: [libelle] });
    },
    async fermer(numero, corps) {
      await appeler("POST", `/issues/${numero}/comments`, { body: corps });
      await appeler("PATCH", `/issues/${numero}`, { state: "closed", state_reason: "completed" });
    },
  };
}

// Faux GitHub tenu dans un fichier JSON : sert aux tests et à rejouer un relevé en local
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
    async fermer(numero, corps) {
      trouver(numero).commentaires.push({ corps });
      trouver(numero).ouverte = false;
      ecrire();
    },
  };
}

// --- Relevé auprès de l'API Mutafriches ------------------------------------------------------

async function lireJson(url, options = {}) {
  // Une redirection emporterait le jeton vers un autre hôte
  const reponse = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(DELAI_RELEVE_MS),
  });
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
  return reponse.json();
}

function messageErreur(cause) {
  const code = cause?.cause?.code;
  return `${cause instanceof Error ? cause.message : "erreur inconnue"}${code ? ` (${code})` : ""}`;
}

async function relever(apiUrl, jeton) {
  const base = `${apiUrl.replace(/\/$/, "")}/api/donnees-externes`;
  const echecs = [];
  // Une réponse sans la liste attendue vaut un échec : une liste vide fermerait toutes les issues
  const lire = async (route, cle, options) => {
    try {
      const corps = await lireJson(`${base}${route}`, options);
      if (!Array.isArray(corps?.[cle]) || corps[cle].length === 0) {
        throw new Error(`réponse sans liste « ${cle} »`);
      }
      return corps;
    } catch (cause) {
      echecs.push({
        route: `${options ? "POST" : "GET"} /api/donnees-externes${route}`,
        erreur: messageErreur(cause),
      });
      return null;
    }
  };

  // Le snapshot de la veille confirme ou non une panne peut-être passagère
  const precedent = await lire("/apis", "apis");
  const snapshot = await lire("/apis/refresh", "apis", {
    method: "POST",
    headers: { "X-Refresh-Token": jeton, "Content-Type": "application/json" },
  });
  const imports = await lire("/imports", "imports");
  return { precedent, snapshot, imports, echecs };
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
  if (options.snapshot) {
    releve = {
      snapshot: fichierJson(options.snapshot),
      precedent: fichierJson(options.precedent),
      imports: fichierJson(options.imports),
      echecs: [],
    };
  } else {
    const manque = !env.API_URL
      ? "URL de l'API non configurée (variable du dépôt)"
      : !env.REFRESH_TOKEN
        ? "Secret API_REFRESH_TOKEN non configuré"
        : null;
    if (manque && !options.issues) {
      if (env.API_URL) throw new Error(manque);
      // Un environnement sans issue (staging) peut ne pas être configuré
      console.log(`${manque} pour ${contexte.environnement} : rien à relever`);
      return;
    }
    // Là où des issues sont tenues, une configuration absente vaut un relevé impossible
    releve = manque
      ? {
          snapshot: null,
          precedent: null,
          imports: null,
          echecs: [{ route: "Configuration du workflow", erreur: manque }],
        }
      : await relever(env.API_URL, env.REFRESH_TOKEN);
  }

  const { snapshot, precedent, imports, echecs } = releve;
  if (snapshot) {
    const enPanne = snapshot.apis.filter((api) => api.status === "down");
    console.log(
      `Relevé ${contexte.environnement} : ${snapshot.apis.length} sondes, ${enPanne.length} en panne`,
    );
    for (const api of enPanne) {
      console.log(`::warning::${api.name} en panne : ${api.error ?? "aucun message"}`);
    }
  }
  for (const echec of echecs) {
    console.log(
      `::error::Relevé ${contexte.environnement} impossible, ${echec.route} : ${echec.erreur}`,
    );
  }

  if (options.issues) {
    const domaines = [
      domaineReleve(echecs, contexte),
      ...(snapshot ? [domaineSondes(snapshot, precedent, contexte)] : []),
      ...(imports ? [domaineImports(imports, contexte)] : []),
    ];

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
  if (echecs.length > 0) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((erreur) => {
    console.error(`::error::${erreur instanceof Error ? erreur.message : erreur}`);
    process.exitCode = 1;
  });
}
