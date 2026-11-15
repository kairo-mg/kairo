// Logique métier partagée, sans Next.js.
export {
  getCell,
  getControlPlane,
  getPublicStorageUrl,
  createCells,
  cellsConfigFromEnv,
  CellsError,
} from "./cells";
export type { ChurchRef, Cells, CellsConfig, Env } from "./cells";
export { getCommunityByHost, createCommunityResolver } from "./community";
export { decideRouting, resolveFallbackHost, resolvePreviewRule, routeByHost } from "./routing";
export type { PreviewRule, RoutingDecision } from "./routing";
export type { CommunityLookup, FetchTheme, ResolverOptions } from "./community";
export { normalizeHost } from "./schemas/host";
export { toCommunity, themeRowSchema, themeRowsSchema, localeSchema } from "./schemas/community";
export { THEME_ROLES, themeSchema, hexColorSchema } from "./schemas/theme";
export type { Theme, ThemeRole } from "./schemas/theme";
export { themeVariables } from "./theme";
export type { ThemeVariables } from "./theme";
export { contrastRatio, readableForeground, hexVersRgb, luminance } from "./contrast";
export type { Community, Locale, ThemeRow } from "./schemas/community";
export {
  SENTRY_IDENTITY_TAGS,
  scrubBreadcrumb,
  scrubEvent,
  scrubText,
  scrubUrl,
} from "./observability";
