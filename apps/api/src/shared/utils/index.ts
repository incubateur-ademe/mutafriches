export {
  getEnvironment,
  isProduction,
  isStaging,
  isDevelopment,
  isTest,
  isDeployed,
  isLocal,
  isEnvironnementNonDeclare,
} from "./environment.utils";
export type { Environment } from "./environment.utils";
export { APP_VERSION } from "./version.utils";
export { safeError } from "./safe-error";
export { estOrigineLocale, normaliserOrigine, normaliserOrigines } from "./origine.utils";
export { mapParLots } from "./lots.utils";
export { doitServirIndexSpa } from "./spa-fallback";
export {
  ORIGINES_MUTAFRICHES,
  ORIGINES_DASHBOARDS_ADEME,
  construireFrameAncestors,
  construireOriginesCors,
  estOrigineCorsAutorisee,
  estOrigineCorsDeclaree,
} from "./origines-autorisees";
