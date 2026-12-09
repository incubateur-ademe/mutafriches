import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clientLocal,
  domaineEchecs,
  domaineImports,
  domaineReleve,
  domaineSondes,
  domaineTemoins,
  signatureSonde,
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

describe("signatureSonde", () => {
  it("distingue une panne durable d'un incident peut-être passager", () => {
    assert.equal(signatureSonde(enPanne404("a")), "http-404");
    assert.equal(signatureSonde(sonde("a", "down", 200, "Format de réponse inattendu")), "format");
    assert.equal(signatureSonde(sonde("a", "down", 503)), "indisponible");
    assert.equal(signatureSonde(sonde("a", "down", 429)), "indisponible");
    assert.equal(signatureSonde(horsDelai("a")), "indisponible");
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

  it("rappelle une fois par semaine, pas tous les jours", async () => {
    const github = clientLocal();
    for (let n = 1; n <= 16; n++) await passage(github, [enPanne404("rga")], jour(n));

    const [issue] = github.etat.issues;
    assert.equal(github.etat.issues.length, 1);
    assert.equal(issue.commentaires.length, 2);
    assert.match(issue.commentaires[0].corps, /Toujours en panne, 7 jours après la dernière note/);
  });

  it("commente quand la panne change de nature", async () => {
    const github = clientLocal();
    await passage(github, [enPanne404("rga")], jour(1));
    await passage(github, [horsDelai("rga")], jour(2));
    await passage(github, [sonde("rga", "down", 503, "Erreur serveur (HTTP 503)")], jour(3));

    const [issue] = github.etat.issues;
    assert.equal(issue.commentaires.length, 1);
    assert.match(issue.commentaires[0].corps, /changé de nature : Délai d'attente dépassé/);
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

    await synchroniser([domaineReleve("HTTP 401", CONTEXTE)], github, jour(2));
    assert.equal(ouvertes(github).length, 2);
    assert.match(github.etat.issues[1].titre, /relevé de production impossible/);

    const domaines = [
      domaineReleve(null, CONTEXTE),
      domaineSondes({ apis: [enPanne404("rga")] }, null, CONTEXTE),
    ];
    await synchroniser(domaines, github, jour(3));
    assert.deepEqual(
      ouvertes(github).map((issue) => issue.titre),
      ["API externe en panne : API rga"],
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

describe("taux d'échec réel des sources", () => {
  const mesure = (...sources) => ({
    apis: [],
    echecsReels: {
      fenetreHeures: 24,
      seuilTauxEchec: 0.3,
      plancherAppels: 20,
      sources: sources.map(([source, appels, echecs, statut]) => ({
        source,
        appels,
        echecs,
        tauxEchec: echecs / appels,
        statut,
      })),
    },
  });
  const cassee = mesure(["GeoRisques-PPR", 137, 137, "en-echec"], ["Lovac", 137, 12, "normal"]);
  const passageEchecs = (github, snapshot, date, precedent = null) =>
    synchroniser([domaineEchecs(snapshot, precedent, CONTEXTE)].filter(Boolean), github, date);

  it("attend un second relevé en échec avant d'ouvrir, puis ne duplique pas", async () => {
    const github = clientLocal();

    const premier = await passageEchecs(github, cassee, jour(1));
    assert.deepEqual(
      premier.map((a) => [a.action, a.cle]),
      [["attendre", "GeoRisques-PPR"]],
    );

    const second = await passageEchecs(github, cassee, jour(2), cassee);
    assert.deepEqual(
      second.map((a) => a.action),
      ["creer"],
    );
    const [issue] = ouvertes(github);
    assert.equal(issue.titre, "Source en échec à l'enrichissement : GeoRisques-PPR");
    assert.equal(issue.libelle, "api-externe");
    assert.match(issue.corps, /100 % \(137 échecs sur 137 enrichissements réels\)/);

    assert.deepEqual(await passageEchecs(github, cassee, jour(3), cassee), []);
    const rappel = await passageEchecs(github, cassee, jour(9), cassee);
    assert.deepEqual(
      rappel.map((a) => a.action),
      ["commenter"],
    );
  });

  it("garde l'issue ouverte sans volume ou sans appel, la ferme sous le seuil", async () => {
    const github = clientLocal();
    await passageEchecs(github, cassee, jour(2), cassee);

    const calme = mesure(["GeoRisques-PPR", 4, 4, "volume-insuffisant"]);
    assert.deepEqual(await passageEchecs(github, calme, jour(3), cassee), []);
    assert.deepEqual(await passageEchecs(github, mesure(), jour(4), calme), []);
    assert.equal(ouvertes(github).length, 1);

    const reparee = mesure(["GeoRisques-PPR", 60, 1, "normal"]);
    const fermeture = await passageEchecs(github, reparee, jour(5), calme);
    assert.deepEqual(
      fermeture.map((a) => a.action),
      ["fermer"],
    );
    assert.equal(ouvertes(github).length, 0);
  });

  it("ne touche à rien quand le relevé ne porte pas la mesure", async () => {
    const github = clientLocal();
    await passageEchecs(github, cassee, jour(2), cassee);

    assert.equal(domaineEchecs({ apis: [], echecsReels: null }, cassee, CONTEXTE), null);
    assert.deepEqual(await passageEchecs(github, { apis: [] }, jour(3), cassee), []);
    assert.equal(ouvertes(github).length, 1);
  });

  it("ne confond pas une sonde et une source de même clé", async () => {
    const github = clientLocal();
    await passage(github, [enPanne404("Lovac")], jour(1));
    const lovac = mesure(["Lovac", 137, 12, "normal"]);

    assert.deepEqual(await passageEchecs(github, lovac, jour(2), lovac), []);
    assert.equal(ouvertes(github).length, 1);
  });
});

describe("sites témoins", () => {
  const temoin = (cle, statut, ecarts = []) => ({
    cle,
    identifiant: "41106000AK0352",
    adresse: "41 avenue de l'Hôtel de Ville, 41600 Lamotte-Beuvron",
    raison: "Parcelle en site Natura 2000",
    statut,
    ecarts,
    sourcesEnEchec: statut === "indetermine" ? ["ApiCartoNature"] : [],
    erreur: null,
  });
  const ecartNature = {
    champ: "zonageEnvironnemental",
    source: "ApiCartoNature",
    attendu: '"natura-2000"',
    obtenu: '"hors-zone"',
  };
  const passageTemoins = (github, resultats, date) =>
    synchroniser([domaineTemoins(resultats, CONTEXTE)], github, date);

  it("ouvre une issue dès le premier écart, la rappelle chaque semaine, puis la ferme", async () => {
    const github = clientLocal();
    const enEcart = [temoin("natura", "ecart", [ecartNature]), temoin("ppr", "conforme")];

    const ouverture = await passageTemoins(github, enEcart, jour(1));
    assert.deepEqual(
      ouverture.map((a) => [a.action, a.cle]),
      [["creer", "natura"]],
    );
    const [issue] = ouvertes(github);
    assert.equal(issue.libelle, "site-temoin");
    assert.equal(issue.titre, "Site témoin en écart : natura");
    assert.match(
      issue.corps,
      /\| `zonageEnvironnemental` \| `ApiCartoNature` \| "natura-2000" \| "hors-zone" \|/,
    );

    assert.deepEqual(await passageTemoins(github, enEcart, jour(2)), []);
    const rappel = await passageTemoins(github, enEcart, jour(8));
    assert.deepEqual(
      rappel.map((a) => a.action),
      ["commenter"],
    );

    const fermeture = await passageTemoins(github, [temoin("natura", "conforme")], jour(9));
    assert.deepEqual(
      fermeture.map((a) => a.action),
      ["fermer"],
    );
  });

  it("n'ouvre ni ne ferme rien pour un témoin indéterminé", async () => {
    const github = clientLocal();

    assert.deepEqual(await passageTemoins(github, [temoin("natura", "indetermine")], jour(1)), []);

    await passageTemoins(github, [temoin("natura", "ecart", [ecartNature])], jour(2));
    assert.deepEqual(await passageTemoins(github, [temoin("natura", "indetermine")], jour(3)), []);
    assert.equal(ouvertes(github).length, 1);
  });

  it("note un écart qui change de champ", async () => {
    const github = clientLocal();
    await passageTemoins(github, [temoin("natura", "ecart", [ecartNature])], jour(1));

    const autre = { ...ecartNature, champ: "zonageReglementaire", source: "ApiCartoGPU" };
    const actions = await passageTemoins(github, [temoin("natura", "ecart", [autre])], jour(2));

    assert.deepEqual(
      actions.map((a) => a.action),
      ["commenter"],
    );
  });
});
