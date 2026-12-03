import { Injectable } from "@nestjs/common";
import { DUREE_CONSERVATION_IDENTIFIANT_VISITEUR_MOIS } from "@mutafriches/shared-types";
import {
  getEnvironment,
  isDeployed,
  isDevelopment,
  isLocal,
  isProduction,
  isReglagesDeTestAutorises,
  isStaging,
  isTest,
} from "../shared/utils/environment.utils";
import { EnvironmentVariables, validateEnvironment } from "./env.validation";

export interface DatabaseConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: { rejectUnauthorized: boolean };
}

// Accès typé et centralisé à la configuration de l'API.
// Source d'autorité pour NODE_ENV : shared/utils/environment.utils (ré-exposé via runtime).
@Injectable()
export class AppConfig {
  private readonly env: EnvironmentVariables;

  constructor() {
    this.env = validateEnvironment(process.env);
  }

  get runtime() {
    return {
      environment: getEnvironment(),
      port: this.env.PORT ?? 3000,
      isProduction: isProduction(),
      isStaging: isStaging(),
      isDevelopment: isDevelopment(),
      isTest: isTest(),
      isDeployed: isDeployed(),
      isLocal: isLocal(),
      reglagesDeTestAutorises: isReglagesDeTestAutorises(),
    };
  }

  // Centralise le choix Scalingo (URL unique) vs configuration locale (DB_*)
  get database(): DatabaseConfig {
    if (this.env.SCALINGO_POSTGRESQL_URL) {
      const url = new URL(this.env.SCALINGO_POSTGRESQL_URL);
      return {
        host: url.hostname,
        port: parseInt(url.port, 10),
        user: url.username,
        password: url.password,
        database: url.pathname.slice(1),
        ssl: { rejectUnauthorized: false },
      };
    }

    return {
      host: this.env.DB_HOST ?? "localhost",
      port: this.env.DB_PORT ?? 5432,
      user: this.env.DB_USER ?? "mutafriches_user",
      password: this.env.DB_PASSWORD ?? "mutafriches_password",
      database: this.env.DB_NAME ?? "mutafriches",
    };
  }

  get origins() {
    return {
      allowed: this.env.ALLOWED_ORIGINS,
      // Reprise seulement : les intégrateurs vivent dans la table `integrateurs` (ADR-0055)
      allowedIntegrators: this.env.ALLOWED_INTEGRATOR_ORIGINS,
    };
  }

  // Sans clé ou sans liste, le contact n'est pas transmis (local, review apps)
  get brevo() {
    return {
      apiKey: this.env.BREVO_API_KEY,
      listeId: this.env.BREVO_LISTE_ID,
    };
  }

  get metabase() {
    return {
      siteUrl: this.env.METABASE_SITE_URL,
      secretKey: this.env.METABASE_SECRET_KEY,
      dashboardId: this.env.METABASE_DASHBOARD_ID ?? 13,
    };
  }

  get externalApis() {
    return {
      georisquesUrl: this.env.GEORISQUES_API_URL,
      enedisUrl: this.env.ENEDIS_API_URL,
      enedisTimeoutMs: this.env.ENEDIS_API_TIMEOUT,
    };
  }

  // URL de l'app pour les scripts (prefetch, seed) : par défaut l'URL publique de
  // l'environnement courant, pour qu'un `pnpm partenaires:prefetch` suffise sur Scalingo.
  // Surchargeable via API_URL.
  private get defaultApiUrl(): string {
    if (isProduction()) return "https://mutafriches.beta.gouv.fr";
    if (isStaging()) return "https://mutafriches.incubateur.ademe.dev";
    return "http://localhost:3000";
  }

  // URL publique de l'application (pages partenaires, liens exposés dans les exports).
  get publicUrl(): string {
    return this.env.API_URL ?? this.defaultApiUrl;
  }

  get conservation() {
    return {
      identifiantVisiteurMois:
        this.env.DUREE_CONSERVATION_VISITEUR_MOIS ?? DUREE_CONSERVATION_IDENTIFIANT_VISITEUR_MOIS,
    };
  }

  get scripts() {
    return {
      apiUrl: this.env.API_URL ?? this.defaultApiUrl,
      apiRefreshToken: this.env.API_REFRESH_TOKEN,
      partenairesPrefetchDelayMs: this.env.PARTENAIRES_PREFETCH_DELAY_MS ?? 1000,
      // Slug pour limiter le pré-chauffe à un partenaire (vide = tous)
      partenaireFiltre: this.env.PARTENAIRE?.trim() || undefined,
    };
  }
}

// Singleton pour les contextes hors injection NestJS (scripts d'import).
let instance: AppConfig | undefined;

export function getAppConfig(): AppConfig {
  if (!instance) {
    instance = new AppConfig();
  }
  return instance;
}

// Réinitialise le singleton. Réservé aux tests qui manipulent process.env.
export function resetAppConfig(): void {
  instance = undefined;
}
