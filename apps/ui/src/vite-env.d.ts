/// <reference types="vite/client" />

// Version injectée au build par Vite (define) depuis le package.json racine
declare const __APP_VERSION__: string;

// Mesure d'audience Matomo (ADR-0058), lue uniquement par shared/analytics/matomo.config.ts
interface ImportMetaEnv {
  readonly VITE_MATOMO_URL?: string;
  readonly VITE_MATOMO_SITE_ID?: string;
  readonly VITE_DEBUG_MATOMO?: string;
}
