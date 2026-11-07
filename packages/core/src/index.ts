// Logique métier partagée, sans Next.js.
export { getCell, getControlPlane, createCells, cellsConfigFromEnv, CellsError } from "./cells";
export type { ChurchRef, Cells, CellsConfig, Env } from "./cells";
export { getCommunityByHost, createCommunityResolver } from "./community";
export { decideRouting, resolveFallbackHost, routeByHost } from "./routing";
export type { RoutingDecision } from "./routing";
export type { CommunityLookup, FetchTheme, ResolverOptions } from "./community";
export { normalizeHost } from "./schemas/host";
export { toCommunity, themeRowSchema, themeRowsSchema, localeSchema } from "./schemas/community";
export type { Community, Locale, ThemeRow } from "./schemas/community";
