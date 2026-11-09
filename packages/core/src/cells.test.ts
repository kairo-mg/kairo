import type { DbClient } from "@kairo/db";
import { describe, expect, it } from "vitest";
import { CellsError, cellsConfigFromEnv, createCells } from "./cells";

const EGLISE = { id: "0c000000-0000-4000-8000-000000000001", cell: "ca-central" };
const CLE_SECRETE = "cle-secrete-ne-jamais-lire";

// Faux clients : on ne se connecte à aucune base, on garde seulement ce qui a servi à les créer
type FauxClient = { url: string; key: string };
function fabrique() {
  const crees: FauxClient[] = [];
  const makeClient = (url: string, key: string) => {
    const client: FauxClient = { url, key };
    crees.push(client);
    return client as unknown as DbClient; // un faux client, jamais utilisé comme un vrai
  };
  return { crees, makeClient };
}

const ENV_PILOTE = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "cle-publique-locale",
  SUPABASE_SECRET_KEY: CLE_SECRETE,
};

describe("cellsConfigFromEnv", () => {
  it("prend NEXT_PUBLIC_SUPABASE_* comme valeurs par défaut de ca-central", () => {
    const config = cellsConfigFromEnv(ENV_PILOTE);
    expect(config.cells["ca-central"]).toEqual({
      url: "http://127.0.0.1:54321",
      publishableKey: "cle-publique-locale",
    });
    expect(config.controlPlane).toBeNull();
  });

  it("préfère CELL_CA_CENTRAL_* aux valeurs par défaut", () => {
    const config = cellsConfigFromEnv({
      ...ENV_PILOTE,
      CELL_CA_CENTRAL_URL: "https://ca.exemple.com",
      CELL_CA_CENTRAL_PUBLISHABLE_KEY: "cle-ca",
    });
    expect(config.cells["ca-central"]).toEqual({
      url: "https://ca.exemple.com",
      publishableKey: "cle-ca",
    });
  });

  it("lit plusieurs cellules et passe de CELL_EU_WEST à eu-west", () => {
    const config = cellsConfigFromEnv({
      ...ENV_PILOTE,
      CELL_EU_WEST_URL: "https://eu.exemple.com",
      CELL_EU_WEST_PUBLISHABLE_KEY: "cle-eu",
    });
    expect(Object.keys(config.cells).sort()).toEqual(["ca-central", "eu-west"]);
    expect(config.cells["eu-west"]?.url).toBe("https://eu.exemple.com");
  });

  it("ne garde jamais la clé secrète", () => {
    expect(JSON.stringify(cellsConfigFromEnv(ENV_PILOTE))).not.toContain(CLE_SECRETE);
  });

  it("n'a aucune cellule si rien n'est configuré", () => {
    expect(cellsConfigFromEnv({}).cells).toEqual({});
  });

  it("refuse une adresse qui n'est pas http ou https, sans écrire la valeur dans l'erreur", () => {
    const env = {
      CELL_CA_CENTRAL_URL: "ftp://secret.exemple.com",
      CELL_CA_CENTRAL_PUBLISHABLE_KEY: "k",
    };
    expect(() => cellsConfigFromEnv(env)).toThrow(CellsError);
    expect(() => cellsConfigFromEnv(env)).toThrow(/CELL_CA_CENTRAL_URL/);
    expect(() => cellsConfigFromEnv(env)).not.toThrow(/secret\.exemple/);
  });

  it("refuse une adresse sans clé publique", () => {
    expect(() => cellsConfigFromEnv({ CELL_CA_CENTRAL_URL: "https://ca.exemple.com" })).toThrow(
      /PUBLISHABLE_KEY/,
    );
  });
});

describe("getCell", () => {
  it("renvoie le client de la cellule de l'église", () => {
    const { crees, makeClient } = fabrique();
    const { getCell } = createCells(ENV_PILOTE, makeClient);
    const client = getCell(EGLISE) as unknown as FauxClient;
    expect(client.url).toBe("http://127.0.0.1:54321");
    expect(client.key).toBe("cle-publique-locale");
    expect(crees).toHaveLength(1);
  });

  it("renvoie le même client la deuxième fois, sans en créer un autre", () => {
    const { crees, makeClient } = fabrique();
    const { getCell } = createCells(ENV_PILOTE, makeClient);
    expect(getCell(EGLISE)).toBe(getCell(EGLISE));
    expect(crees).toHaveLength(1);
  });

  it("n'utilise jamais la clé secrète", () => {
    const { crees, makeClient } = fabrique();
    const { getCell, getControlPlane } = createCells(ENV_PILOTE, makeClient);
    getCell(EGLISE);
    getControlPlane();
    expect(JSON.stringify(crees)).not.toContain(CLE_SECRETE);
  });

  it("refuse une cellule inconnue", () => {
    const { getCell } = createCells(ENV_PILOTE, fabrique().makeClient);
    expect(() => getCell({ ...EGLISE, cell: "eu-west" })).toThrow(/eu-west/);
    expect(() => getCell({ ...EGLISE, cell: "eu-west" })).toThrowError(
      expect.objectContaining({ code: "unknown_cell" }),
    );
  });

  it.each([
    ["identifiant qui n'est pas un UUID", { id: "x", cell: "ca-central" }],
    ["cellule vide", { id: EGLISE.id, cell: "" }],
    ["cellule avec des majuscules", { id: EGLISE.id, cell: "CA-CENTRAL" }],
    ["cellule qui tente de lire une variable", { id: EGLISE.id, cell: "../etc" }],
  ])("refuse une église mal formée : %s", (_nom, eglise) => {
    const { getCell } = createCells(ENV_PILOTE, fabrique().makeClient);
    expect(() => getCell(eglise)).toThrowError(expect.objectContaining({ code: "invalid_church" }));
  });

  it("échoue clairement si rien n'est configuré, et seulement quand on s'en sert", () => {
    const { getCell } = createCells({}, fabrique().makeClient);
    expect(() => getCell(EGLISE)).toThrowError(expect.objectContaining({ code: "unknown_cell" }));
  });
});

describe("getControlPlane", () => {
  it("utilise la base de ca-central au pilote", () => {
    const { getControlPlane } = createCells(ENV_PILOTE, fabrique().makeClient);
    expect((getControlPlane() as unknown as FauxClient).url).toBe("http://127.0.0.1:54321");
  });

  it("utilise CONTROL_PLANE_* quand ils existent", () => {
    const { getControlPlane } = createCells(
      {
        ...ENV_PILOTE,
        CONTROL_PLANE_URL: "https://controle.exemple.com",
        CONTROL_PLANE_PUBLISHABLE_KEY: "cle-controle",
      },
      fabrique().makeClient,
    );
    expect((getControlPlane() as unknown as FauxClient).url).toBe("https://controle.exemple.com");
  });

  it("renvoie toujours le même client", () => {
    const { crees, makeClient } = fabrique();
    const { getControlPlane } = createCells(ENV_PILOTE, makeClient);
    expect(getControlPlane()).toBe(getControlPlane());
    expect(crees).toHaveLength(1);
  });

  it("échoue clairement si rien n'est configuré", () => {
    const { getControlPlane } = createCells({}, fabrique().makeClient);
    expect(() => getControlPlane()).toThrowError(expect.objectContaining({ code: "config" }));
  });
});

describe("getPublicStorageUrl", () => {
  const CHEMIN = "communities/0a000000-0000-4000-8000-000000000001/logo.png";

  it("construit l'adresse publique à partir de l'adresse du plan de contrôle", () => {
    const { getPublicStorageUrl } = createCells(ENV_PILOTE, fabrique().makeClient);
    expect(getPublicStorageUrl("branding", CHEMIN)).toBe(
      `http://127.0.0.1:54321/storage/v1/object/public/branding/${CHEMIN}`,
    );
  });

  it("utilise CONTROL_PLANE_URL quand il existe, et retire la barre finale", () => {
    const { getPublicStorageUrl } = createCells(
      {
        ...ENV_PILOTE,
        CONTROL_PLANE_URL: "https://controle.exemple.com/",
        CONTROL_PLANE_PUBLISHABLE_KEY: "cle",
      },
      fabrique().makeClient,
    );
    expect(getPublicStorageUrl("branding", "a/logo.svg")).toBe(
      "https://controle.exemple.com/storage/v1/object/public/branding/a/logo.svg",
    );
  });

  it.each([
    ["un chemin qui remonte dans les dossiers", "communities/../secret.png"],
    ["une barre au début", "/communities/a/logo.png"],
    ["un lien complet", "https://exemple.com/logo.png"],
    ["une barre oblique inverse", "communities\\a\\logo.png"],
    ["un point-point encodé", "communities/%2e%2e/logo.png"],
    ["un espace", "communities/a b/logo.png"],
    ["un point d'interrogation", "communities/a/logo.png?token=1"],
    ["un chemin vide", ""],
  ])("refuse %s", (_nom, chemin) => {
    const { getPublicStorageUrl } = createCells(ENV_PILOTE, fabrique().makeClient);
    expect(() => getPublicStorageUrl("branding", chemin)).toThrowError(
      expect.objectContaining({ code: "invalid_path" }),
    );
  });

  it.each(["", "Branding", "../x", "a/b", "branding?x=1"])(
    "refuse le compartiment %j",
    (compartiment) => {
      const { getPublicStorageUrl } = createCells(ENV_PILOTE, fabrique().makeClient);
      expect(() => getPublicStorageUrl(compartiment, CHEMIN)).toThrowError(
        expect.objectContaining({ code: "invalid_path" }),
      );
    },
  );

  it("échoue clairement si rien n'est configuré", () => {
    const { getPublicStorageUrl } = createCells({}, fabrique().makeClient);
    expect(() => getPublicStorageUrl("branding", CHEMIN)).toThrowError(
      expect.objectContaining({ code: "config" }),
    );
  });
});
