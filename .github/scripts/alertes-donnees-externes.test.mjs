import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clientLocal,
  domaineImports,
  domaineReleve,
  domaineSondes,
  estPanneDurable,
  synchroniser,
} from "./alertes-donnees-externes.mjs";

const CONTEXTE = {
  environnement: "production",
  releveLe: "2026-12-09T05:00:00.000Z",
  pageSuivi: "https://mutafriches.beta.gouv.fr/donnees-utilisees",
  depotUrl: "https://github.com/incubateur-ademe/mutafriches",
  runUrl: null,
};

function sonde(key, status, httpStatus, error = null) {
  return {
    key,
    name: `API ${key}`,
    healthCheckUrl: `https://exemple.invalid/${key}`,
    adapterFile: `apps/api/src/enrichissement/adapters/${key}.service.ts`,
    docUrl: "https://exemple.invalid/doc",
    status,
    httpStatus,
    responseTimeMs: 120,
    error,
  };
}

const enPanne404 = (key) =>
  sonde(key, "down", 404, "Route introuvable ou sans résultat (HTTP 404)");
const horsDelai = (key) => sonde(key, "down", null, "Délai d'attente dépassé (5 s)");
const retablie = (key) => sonde(key, "up", 200);
const jour = (n) => new Date(Date.UTC(2026, 11, n, 5, 0, 0));

// Un passage du workflow : relevé des sondes puis synchronisation des issues
async function passage(github, apis, date, precedent = null) {
  const domaines = [domaineSondes({ apis }, precedent && { apis: precedent }, CONTEXTE)];
  return synchroniser(domaines, github, date);
}

const ouvertes = (github) => github.etat.issues.filter((issue) => issue.ouverte);

describe("estPanneDurable", () => {
  it("distingue une panne durable d'un incident peut-être passager", () => {
    assert.equal(estPanneDurable(enPanne404("a")), true);
    assert.equal(estPanneDurable(sonde("a", "down", 200, "Format de réponse inattendu")), true);
    assert.equal(estPanneDurable(sonde("a", "down", 503)), false);
    assert.equal(estPanneDurable(sonde("a", "down", 429)), false);
    assert.equal(estPanneDurable(horsDelai("a")), false);
  });
});

describe("issues des sondes", () => {
  it("ouvre une issue, ne la duplique pas, puis la ferme au retour à la normale", async () => {
    const github = clientLocal();

    await passage(github, [enPanne404("rga"), retablie("bdnb")], jour(9));
    assert.equal(github.etat.issues.length, 1);
    const [issue] = github.etat.issues;
    assert.equal(issue.titre, "API externe en panne : API rga");
    assert.equal(issue.libelle, "api-externe");
    for (const attendu of [
      "API rga",
      "| Statut HTTP | 404 |",
      "Route introuvable ou sans résultat (HTTP 404)",
      "https://exemple.invalid/rga",
      "apps/api/src/enrichissement/adapters/rga.service.ts",
      "https://mutafriches.beta.gouv.fr/donnees-utilisees",
    ]) {
      assert.ok(issue.corps.includes(attendu), `corps sans « ${attendu} »`);
    }

    const secondPassage = await passage(github, [enPanne404("rga"), retablie("bdnb")], jour(10));
    assert.deepEqual(secondPassage, []);
    assert.equal(github.etat.issues.length, 1);
    assert.equal(issue.commentaires.length, 0);

    await passage(github, [retablie("rga"), retablie("bdnb")], jour(11));
    assert.equal(issue.ouverte, false);
    assert.match(issue.commentaires[0].corps, /répond de nouveau \(HTTP 200, 120 ms\)/);

    // Une rechute après fermeture ouvre une nouvelle issue
    await passage(github, [enPanne404("rga")], jour(12));
    assert.equal(ouvertes(github).length, 1);
    assert.equal(github.etat.issues.length, 2);
  });

  it("n'écrit rien sur une issue ouverte tant que la panne dure", async () => {
    const github = clientLocal();
    await passage(github, [enPanne404("rga")], jour(1));
    for (let n = 2; n <= 16; n++) {
      assert.deepEqual(await passage(github, [horsDelai("rga")], jour(n)), []);
    }

    assert.equal(github.etat.issues.length, 1);
    assert.equal(github.etat.issues[0].commentaires.length, 0);
  });

  it("attend un deuxième relevé en panne avant d'ouvrir pour un incident passager", async () => {
    const github = clientLocal();

    const premier = await passage(github, [horsDelai("rga")], jour(1), [retablie("rga")]);
    assert.equal(github.etat.issues.length, 0);
    assert.equal(premier[0].action, "attendre");

    await passage(github, [horsDelai("rga")], jour(2), [horsDelai("rga")]);
    assert.equal(ouvertes(github).length, 1);
  });

  it("ferme l'issue d'une sonde retirée du registre", async () => {
    const github = clientLocal();
    await passage(github, [enPanne404("ancienne"), retablie("bdnb")], jour(1));
    await passage(github, [retablie("bdnb")], jour(2));

    const [issue] = github.etat.issues;
    assert.equal(issue.ouverte, false);
    assert.match(issue.commentaires[0].corps, /n'est plus surveillée/);
  });

  it("laisse ouverte l'issue d'une sonde non mesurée", async () => {
    const github = clientLocal();
    await passage(github, [enPanne404("rga")], jour(1));
    await passage(github, [sonde("rga", "non-teste", null)], jour(2));
    // Un relevé mal formé (statut absent) ne vaut pas un rétablissement
    await passage(github, [sonde("rga", undefined, 200)], jour(3));

    assert.equal(ouvertes(github).length, 1);
  });

  it("n'écrit rien en simulation", async () => {
    const github = clientLocal();
    const domaines = [domaineSondes({ apis: [enPanne404("rga")] }, null, CONTEXTE)];
    const actions = await synchroniser(domaines, github, jour(1), { dryRun: true });

    assert.equal(actions[0].action, "creer");
    assert.equal(github.etat.issues.length, 0);
  });
});

describe("relevé impossible", () => {
  it("ouvre une issue sans toucher à celles des sondes, puis la ferme au relevé suivant", async () => {
    const github = clientLocal();
    await passage(github, [enPanne404("rga")], jour(1));

    const echec = { route: "POST /api/donnees-externes/apis/refresh", erreur: "HTTP 401" };
    await synchroniser([domaineReleve([echec], CONTEXTE)], github, jour(2));
    assert.equal(ouvertes(github).length, 2);
    assert.match(github.etat.issues[1].titre, /relevé de production impossible/);
    assert.ok(
      github.etat.issues[1].corps.includes(
        "| `POST /api/donnees-externes/apis/refresh` | HTTP 401 |",
      ),
    );

    const domaines = [
      domaineReleve([], CONTEXTE),
      domaineSondes({ apis: [enPanne404("rga")] }, null, CONTEXTE),
    ];
    await synchroniser(domaines, github, jour(3));
    assert.deepEqual(
      ouvertes(github).map((issue) => issue.titre),
      ["API externe en panne : API rga"],
    );
  });
});

describe("relevé partiel", () => {
  it("signale l'échec du relevé des référentiels sans fermer leurs issues", async () => {
    const github = clientLocal();
    const vide = {
      imports: [
        {
          key: "bpe",
          label: "BPE",
          rowsInDb: 0,
          status: "success",
          lastImportAt: null,
          docUrl: "x",
        },
      ],
    };
    await synchroniser([domaineImports(vide, CONTEXTE)], github, jour(1));

    // Le relevé des sondes aboutit, celui des référentiels échoue : leur domaine est absent
    const echec = { route: "GET /api/donnees-externes/imports", erreur: "HTTP 500" };
    const domaines = [
      domaineReleve([echec], CONTEXTE),
      domaineSondes({ apis: [retablie("rga")] }, null, CONTEXTE),
    ];
    await synchroniser(domaines, github, jour(2));

    assert.deepEqual(
      ouvertes(github).map((issue) => issue.titre),
      [
        "Référentiel vide en production : BPE",
        "Monitoring des sources externes : relevé de production impossible",
      ],
    );
  });
});

describe("référentiels vides", () => {
  const imports = (rowsInDb) => ({
    imports: [
      { key: "bpe", label: "BPE", rowsInDb, status: "success", lastImportAt: null, docUrl: "x" },
      {
        key: "qpv",
        label: "QPV",
        rowsInDb: 1609,
        status: "success",
        lastImportAt: null,
        docUrl: "x",
      },
    ],
  });

  it("ouvre une issue par table vide et la ferme une fois la table remplie", async () => {
    const github = clientLocal();

    await synchroniser([domaineImports(imports(0), CONTEXTE)], github, jour(1));
    assert.equal(github.etat.issues.length, 1);
    assert.equal(github.etat.issues[0].titre, "Référentiel vide en production : BPE");
    assert.equal(github.etat.issues[0].libelle, "referentiel-vide");

    await synchroniser([domaineImports(imports(0), CONTEXTE)], github, jour(2));
    assert.equal(github.etat.issues.length, 1);

    await synchroniser([domaineImports(imports(42), CONTEXTE)], github, jour(3));
    assert.equal(ouvertes(github).length, 0);
  });
});
