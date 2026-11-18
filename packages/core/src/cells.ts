import { createDbClient, type DbClient, type DbClientOptions } from "@kairo/db";
import { z } from "zod";
import { regionSchema } from "./schemas/cell";

// ---------------------------------------------------------------------------
// getCell et getControlPlane : les SEULS endroits où l'on trouve l'adresse d'une base (règle 9, décision 2).
//
// - Une « cellule » est une base de données par région. Au pilote il n'y en a qu'une : ca-central.
//   Le jour où l'Europe arrive, on ne change que ce fichier et la configuration.
// - Le « plan de contrôle » (schéma kairo : communautés, domaines, églises) se lit AVANT de connaître une
//   église, donc il a sa propre porte d'entrée. Au pilote, c'est la même base que ca-central.
// - On ne lit jamais SUPABASE_SECRET_KEY ici (règle 3) : les clients rendus n'ont que la clé publique.
// ---------------------------------------------------------------------------

export type Env = Record<string, string | undefined>;

// Une église, vue depuis ce fichier : son identifiant et la région de sa cellule (kairo.cells.region)
export type ChurchRef = { id: string; cell: string };

// L'adresse d'une base et sa clé PUBLIQUE (jamais la clé secrète : règle 3)
export type DbConfig = { url: string; publishableKey: string };
export type CellsConfig = {
  cells: Record<string, DbConfig>;
  controlPlane: DbConfig | null;
  // Délai maximal d'un appel au plan de contrôle (CONTROL_PLANE_TIMEOUT_MS) ; absent = 3 s, valeur par défaut de @kairo/db
  controlPlaneTimeoutMs: number | undefined;
};

// Erreurs techniques, jamais affichées telles quelles à une personne (règle 14). Elles ne contiennent
// jamais une valeur de configuration, seulement le NOM de la variable en cause.
export class CellsError extends Error {
  readonly code: "config" | "unknown_cell" | "invalid_church" | "invalid_path";
  constructor(code: CellsError["code"], message: string) {
    super(message);
    this.name = "CellsError";
    this.code = code;
  }
}

const churchRefSchema = z.object({ id: z.uuid(), cell: regionSchema });
const urlSchema = z.url({ protocol: /^https?$/ });

// Un nombre entier de millisecondes, écrit en chiffres seulement : « 3000 », jamais « 3s », « 3000ms » ni « 1e3 ».
// De 500 ms (en dessous, une base saine expirerait) à 30 000 ms (au-delà, la personne a déjà quitté la page).
const timeoutSchema = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)
  .pipe(z.number().int().min(500).max(30_000));

function readTimeout(env: Env, name: string): number | undefined {
  const brut = env[name];
  if (brut === undefined) return undefined;
  const lu = timeoutSchema.safeParse(brut);
  if (!lu.success) {
    // Le NOM de la variable, jamais sa valeur
    throw new CellsError(
      "config",
      `Configuration invalide : ${name} doit être un nombre entier de millisecondes, de 500 à 30000`,
    );
  }
  return lu.data;
}

// Un fichier public du stockage : le compartiment (« branding ») et le chemin du fichier dans ce compartiment.
// Le chemin vient de la base : on refuse tout ce qui pourrait sortir du compartiment ou changer l'adresse.
const bucketSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);
const objectPathSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/)
  .refine((chemin) => !chemin.includes(".."));

function readDbConfig(env: Env, urlName: string, keyName: string): DbConfig | null {
  const url = env[urlName];
  const key = env[keyName];
  if (url === undefined && key === undefined) {
    return null;
  }
  if (!urlSchema.safeParse(url).success) {
    throw new CellsError(
      "config",
      `Configuration invalide : ${urlName} doit être une adresse http ou https`,
    );
  }
  if (typeof key !== "string" || key.trim() === "") {
    throw new CellsError("config", `Configuration invalide : ${keyName} est manquante`);
  }
  return { url: url as string, publishableKey: key };
}

// Lit la configuration dans les variables d'environnement :
//   CELL_CA_CENTRAL_URL et CELL_CA_CENTRAL_PUBLISHABLE_KEY   -> la cellule « ca-central »
//   CONTROL_PLANE_URL et CONTROL_PLANE_PUBLISHABLE_KEY       -> le plan de contrôle (facultatif)
// Au pilote, NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY servent de valeurs par défaut
// pour ca-central, et le plan de contrôle est la même base.
export function cellsConfigFromEnv(env: Env): CellsConfig {
  const cells: Record<string, DbConfig> = {};

  for (const name of Object.keys(env)) {
    const match = /^CELL_([A-Z0-9]+(?:_[A-Z0-9]+)*)_URL$/.exec(name);
    const part = match?.[1];
    if (part === undefined) {
      continue;
    }
    const region = part.toLowerCase().replaceAll("_", "-");
    const config = readDbConfig(env, name, `CELL_${part}_PUBLISHABLE_KEY`);
    if (config !== null) {
      cells[region] = config;
    }
  }

  if (cells["ca-central"] === undefined) {
    const fallback = readDbConfig(
      env,
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
    if (fallback !== null) {
      cells["ca-central"] = fallback;
    }
  }

  return {
    cells,
    controlPlane: readDbConfig(env, "CONTROL_PLANE_URL", "CONTROL_PLANE_PUBLISHABLE_KEY"),
    controlPlaneTimeoutMs: readTimeout(env, "CONTROL_PLANE_TIMEOUT_MS"),
  };
}

export type Cells = {
  // Le client de la base d'une église (sa cellule)
  getCell: (church: ChurchRef) => DbClient;
  // Le client du plan de contrôle. N'appeler QUE des fonctions publiques prévues (get_community_theme),
  // jamais les tables du schéma kairo directement.
  getControlPlane: () => DbClient;
  // L'adresse publique d'un fichier du stockage (le logo d'une communauté, par exemple). Elle part de l'adresse
  // du plan de contrôle : comme toute adresse de base, elle ne se trouve qu'ici (règle 9).
  getPublicStorageUrl: (bucket: string, path: string) => string;
  // L'adresse et la clé PUBLIQUE d'une cellule, pour les clients AVEC SESSION (@supabase/ssr, V02-01) : ils se
  // créent à chaque requête avec les cookies de la personne, donc pas ici. Une communauté se connecte toujours
  // à SA cellule (community.cell, décision 24), là où vivent ses comptes.
  getCellConfig: (region: string) => DbConfig;
};

// Fabrique de cellules. « makeClient » existe pour les tests : ils ne créent pas de vrais clients.
export function createCells(
  env: Env,
  makeClient: (url: string, key: string, options?: DbClientOptions) => DbClient = createDbClient,
): Cells {
  let config: CellsConfig | undefined;
  const cellClients = new Map<string, DbClient>();
  let controlPlaneClient: DbClient | undefined;

  // La configuration n'est lue qu'au premier besoin : importer ce fichier ne plante jamais
  const load = (): CellsConfig => (config ??= cellsConfigFromEnv(env));

  return {
    getCell(church) {
      const parsed = churchRefSchema.safeParse(church);
      if (!parsed.success) {
        throw new CellsError(
          "invalid_church",
          "Référence d'église invalide : identifiant ou cellule incorrect",
        );
      }
      const region = parsed.data.cell;

      const existing = cellClients.get(region);
      if (existing !== undefined) {
        return existing;
      }
      const cell = load().cells[region];
      if (cell === undefined) {
        throw new CellsError("unknown_cell", `Cellule inconnue ou non configurée : ${region}`);
      }
      const client = makeClient(cell.url, cell.publishableKey);
      cellClients.set(region, client);
      return client;
    },

    getControlPlane() {
      if (controlPlaneClient !== undefined) {
        return controlPlaneClient;
      }
      const loaded = load();
      const target = loaded.controlPlane ?? loaded.cells["ca-central"];
      if (target === undefined) {
        throw new CellsError(
          "config",
          "Le plan de contrôle n'est pas configuré (CONTROL_PLANE_URL ou ca-central)",
        );
      }
      // Le délai du plan de contrôle est réglable (CONTROL_PLANE_TIMEOUT_MS) ; les cellules gardent les 3 s par défaut
      controlPlaneClient = makeClient(
        target.url,
        target.publishableKey,
        loaded.controlPlaneTimeoutMs === undefined
          ? undefined
          : { timeoutMs: loaded.controlPlaneTimeoutMs },
      );
      return controlPlaneClient;
    },

    getCellConfig(region) {
      if (!regionSchema.safeParse(region).success) {
        throw new CellsError("unknown_cell", "Région de cellule invalide");
      }
      const cell = load().cells[region];
      if (cell === undefined) {
        throw new CellsError("unknown_cell", `Cellule inconnue ou non configurée : ${region}`);
      }
      // Une copie : personne ne peut modifier la configuration gardée ici
      return { url: cell.url, publishableKey: cell.publishableKey };
    },

    getPublicStorageUrl(bucket, path) {
      if (!bucketSchema.safeParse(bucket).success || !objectPathSchema.safeParse(path).success) {
        throw new CellsError(
          "invalid_path",
          "Chemin de fichier invalide : compartiment ou chemin incorrect",
        );
      }
      const loaded = load();
      const target = loaded.controlPlane ?? loaded.cells["ca-central"];
      if (target === undefined) {
        throw new CellsError(
          "config",
          "Le plan de contrôle n'est pas configuré (CONTROL_PLANE_URL ou ca-central)",
        );
      }
      const base = target.url.replace(/\/+$/, "");
      const chemin = path.split("/").map(encodeURIComponent).join("/");
      return `${base}/storage/v1/object/public/${bucket}/${chemin}`;
    },
  };
}

// Les variables d'environnement du processus, sans dépendre de Node : le middleware tourne sur l'Edge
function processEnv(): Env {
  return (globalThis as { process?: { env?: Env } }).process?.env ?? {};
}

let defaultCells: Cells | undefined;
const cells = (): Cells => (defaultCells ??= createCells(processEnv()));

export const getCell = (church: ChurchRef): DbClient => cells().getCell(church);
export const getControlPlane = (): DbClient => cells().getControlPlane();
export const getPublicStorageUrl = (bucket: string, path: string): string =>
  cells().getPublicStorageUrl(bucket, path);
export const getCellConfig = (region: string): DbConfig => cells().getCellConfig(region);
