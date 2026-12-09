import { existsSync, readdirSync, readFileSync } from "fs";
import * as path from "path";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";
import { ROUTES_API_CARTO_NATURE } from "../enrichissement/adapters/api-carto/nature/api-carto-nature.constants";
import { API_MONITORING_ENTRIES, type ApiMonitoringEntry } from "./api-monitoring.config";

const RACINE_DEPOT = path.resolve(__dirname, "../../../..");
const DOSSIER_ADAPTERS = path.resolve(__dirname, "../enrichissement/adapters");

// Espaces de noms XML, pages de documentation et systèmes de coordonnées : des littéraux qui
// ne sont pas des routes
const URL_IGNOREES = /^https?:\/\/(www\.opengis\.net\/|apicarto\.ign\.fr\/api\/doc\/)/;
const COUCHE_IGNOREE = /^(EPSG|urn):/;

type TypeRoute = "url" | "chemin" | "couche";

interface RouteAdapter {
  /** Dossier du fichier, relatif à la racine du dépôt */
  dossier: string;
  fichier: string;
  type: TypeRoute;
  valeur: string;
}

function fichiersSources(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) return fichiersSources(chemin);
    return /\.ts$/.test(entree.name) && !/\.spec\.ts$/.test(entree.name) ? [chemin] : [];
  });
}

// Littéraux de chaîne d'un fichier, morceaux de gabarits compris, hors imports et commentaires
function litteraux(fichier: string): string[] {
  const source = ts.createSourceFile(
    fichier,
    readFileSync(fichier, "utf-8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const textes: string[] = [];
  const visiter = (noeud: ts.Node): void => {
    if (ts.isImportDeclaration(noeud)) return;
    if (ts.isStringLiteral(noeud) || ts.isNoSubstitutionTemplateLiteral(noeud)) {
      textes.push(noeud.text);
    } else if (ts.isTemplateExpression(noeud)) {
      textes.push(noeud.head.text, ...noeud.templateSpans.map((span) => span.literal.text));
    }
    ts.forEachChild(noeud, visiter);
  };
  visiter(source);
  return textes;
}

// Une route s'écrit en littéral : URL absolue, chemin commençant par « / » ou couche WFS
function routeDe(texte: string): { type: TypeRoute; valeur: string } | null {
  if (/^https?:\/\//.test(texte)) {
    return URL_IGNOREES.test(texte) ? null : { type: "url", valeur: texte.split("?")[0] };
  }
  const chemin = /^(\/[A-Za-z0-9_.-]+)+/.exec(texte)?.[0];
  if (chemin) return { type: "chemin", valeur: chemin };
  if (/^[\w.-]+:[\w.-]+$/.test(texte) && !COUCHE_IGNOREE.test(texte)) {
    return { type: "couche", valeur: texte };
  }
  return null;
}

function routesDesAdapters(): RouteAdapter[] {
  return fichiersSources(DOSSIER_ADAPTERS).flatMap((fichier) => {
    const relatif = path.relative(RACINE_DEPOT, fichier);
    const routes = new Map<string, RouteAdapter>();
    for (const texte of litteraux(fichier)) {
      const route = routeDe(texte);
      if (!route) continue;
      routes.set(`${route.type} ${route.valeur}`, {
        dossier: path.dirname(relatif),
        fichier: relatif,
        ...route,
      });
    }
    return [...routes.values()];
  });
}

// Une sonde répond d'une route écrite dans le dossier de son adapter ou plus haut
// (les routes GéoRisques vivent dans georisques.constants.ts, un cran au-dessus des services).
function memeAdapter(route: RouteAdapter, sonde: ApiMonitoringEntry): boolean {
  return `${path.dirname(sonde.adapterFile)}/`.startsWith(`${route.dossier}/`);
}

function sansRequete(url: string): string {
  return url.split("?")[0];
}

function couvre(sonde: ApiMonitoringEntry, route: RouteAdapter): boolean {
  if (!memeAdapter(route, sonde)) return false;
  const url = sonde.healthCheckUrl;
  switch (route.type) {
    case "url":
      return sansRequete(url) === route.valeur || url.startsWith(`${route.valeur}/`);
    case "chemin":
      return sansRequete(url).endsWith(route.valeur);
    case "couche":
      return new URL(url).searchParams.get("TYPENAMES") === route.valeur;
  }
}

// Une sonde vise bien une route de l'adapter si son URL se termine par un de ses chemins,
// ou est exactement une de ses URL (services sans chemin : WFS, itinéraire, annuaire)
function viseUneRouteAppelee(sonde: ApiMonitoringEntry, routes: RouteAdapter[]): boolean {
  const cible = sansRequete(sonde.healthCheckUrl);
  return routes.some(
    (route) =>
      memeAdapter(route, sonde) &&
      ((route.type === "chemin" && cible.endsWith(route.valeur)) ||
        (route.type === "url" && cible === route.valeur)),
  );
}

// Garde-fou : en décembre 2026, trois routes retirées côté fournisseur sont restées invisibles
// parce que le monitoring sondait une route par API, et pas celles que l'adapter appelait.
describe("API_MONITORING_ENTRIES — cohérence avec les routes des adapters", () => {
  const routes = routesDesAdapters();

  it("a des clés uniques", () => {
    const cles = API_MONITORING_ENTRIES.map((e) => e.key);
    expect(new Set(cles).size).toBe(cles.length);
  });

  it("trouve les routes dans les sources des adapters", () => {
    // Si l'analyse ne lit plus rien, les tests suivants passeraient à vide
    expect(routes.filter((r) => r.type === "chemin").length).toBeGreaterThan(20);
    expect(routes.filter((r) => r.type === "couche").length).toBeGreaterThan(2);
  });

  it("sonde chaque route appelée par un adapter", () => {
    const sansSonde = routes
      .filter((route) => !API_MONITORING_ENTRIES.some((sonde) => couvre(sonde, route)))
      .map((route) => `${route.valeur} (${route.fichier})`);

    expect(
      sansSonde,
      `routes sans sonde dans API_MONITORING_ENTRIES :\n${sansSonde.join("\n")}`,
    ).toEqual([]);
  });

  it("ne sonde que des routes appelées par l'adapter déclaré", () => {
    const horsAdapter = API_MONITORING_ENTRIES.filter(
      (sonde) => !viseUneRouteAppelee(sonde, routes),
    ).map((sonde) => `${sonde.key} : ${sonde.healthCheckUrl}`);

    expect(
      horsAdapter,
      `sondes visant une route que l'adapter n'appelle pas :\n${horsAdapter.join("\n")}`,
    ).toEqual([]);
  });

  // Le retrait d'une seule route fausse le zonage environnemental sans toucher les autres
  it.each(Object.values(ROUTES_API_CARTO_NATURE))(
    "sonde la route API Carto Nature %s interrogée par l'adapter",
    (route) => {
      const sondes = API_MONITORING_ENTRIES.filter(
        (entry) => entry.healthCheckUrl === `https://apicarto.ign.fr/api${route}`,
      );

      expect(sondes).toHaveLength(1);
      expect(sondes[0].healthCheckMethod).toBe("POST");
      expect(sondes[0].healthCheckPayload).toEqual({
        geom: { type: "Point", coordinates: [2.3522, 48.8566] },
      });
    },
  );

  it("ne référence que des fichiers d'adapter existants", () => {
    for (const sonde of API_MONITORING_ENTRIES) {
      expect(
        existsSync(path.join(RACINE_DEPOT, sonde.adapterFile)),
        `${sonde.key} : ${sonde.adapterFile} introuvable`,
      ).toBe(true);
    }
  });

  it("n'écrit aucun secret dans une URL de sonde", () => {
    // Les URL de sonde sont publiées (page /donnees-utilisees, issues GitHub)
    for (const sonde of API_MONITORING_ENTRIES) {
      expect(sonde.healthCheckUrl, sonde.key).not.toMatch(/(token|apikey|api_key|secret|key=)/i);
    }
  });

  it("ne sonde la BDNB qu'une fois par cycle (quota mensuel par IP)", () => {
    const sondesBdnb = API_MONITORING_ENTRIES.filter(
      (e) => new URL(e.healthCheckUrl).hostname === "api.bdnb.io",
    );
    expect(sondesBdnb).toHaveLength(1);
  });
});
