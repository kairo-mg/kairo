import { describe, expect, it, vi } from "vitest";
import {
  createCommunityResolver,
  sharedCommunityKey,
  type FetchTheme,
  type SharedCommunityCache,
} from "./community";

const VDH = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logo_path: "communities/0a000000-0000-4000-8000-000000000001/logo.png",
  primary_color: "#006C69",
  default_locale: "fr",
  theme: {},
  cell: "ca-central",
};

// Un résolveur avec une fausse base et une horloge qu'on avance à la main
function banc(options: { fetchTheme?: FetchTheme; maxEntries?: number } = {}) {
  let maintenant = 0;
  const fetchTheme = vi.fn<FetchTheme>(options.fetchTheme ?? (async () => [VDH]));
  const onError = vi.fn();
  const resolve = createCommunityResolver({
    fetchTheme,
    maxEntries: options.maxEntries,
    now: () => maintenant,
    onError,
  });
  return {
    resolve,
    fetchTheme,
    onError,
    avancer: (ms: number) => {
      maintenant += ms;
    },
  };
}

describe("résultat", () => {
  it("found : une communauté active, en camelCase", async () => {
    const { resolve } = banc();
    expect(await resolve("vdh.localhost")).toEqual({
      status: "found",
      community: {
        id: VDH.id,
        slug: "vdh",
        name: "Vases d'honneur",
        logoPath: VDH.logo_path,
        primaryColor: "#006C69",
        defaultLocale: "fr",
        theme: {},
        cell: "ca-central",
      },
    });
  });

  it("found aussi quand le logo et la couleur sont vides", async () => {
    const { resolve } = banc({
      fetchTheme: async () => [{ ...VDH, logo_path: null, primary_color: null }],
    });
    expect(await resolve("eglise-test.localhost")).toMatchObject({
      status: "found",
      community: { logoPath: null, primaryColor: null },
    });
  });

  it("unknown : aucun domaine ne correspond", async () => {
    const { resolve } = banc({ fetchTheme: async () => [] });
    expect(await resolve("inconnu.localhost")).toEqual({ status: "unknown" });
  });

  it("error : la base échoue (jamais confondu avec unknown)", async () => {
    const { resolve, onError } = banc({
      fetchTheme: async () => {
        throw new Error("base injoignable");
      },
    });
    expect(await resolve("vdh.localhost")).toEqual({ status: "error" });
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe("adresse nettoyée avant la base", () => {
  it.each(["VDH.LocalHost", "vdh.localhost:3000", "vdh.localhost.", "  vdh.localhost  "])(
    "interroge la base avec « vdh.localhost » pour %s",
    async (entree) => {
      const { resolve, fetchTheme } = banc();
      await resolve(entree);
      expect(fetchTheme).toHaveBeenCalledExactlyOnceWith("vdh.localhost");
    },
  );

  it.each([
    ["vide", ""],
    ["IPv6", "[::1]:3000"],
    ["chemin", "vdh.localhost/../admin"],
    ["accentué", "église.example"],
    ["signe Kelvin", "Kairo.localhost"],
    ["trop long", "a".repeat(5000)],
    ["nul", null],
    ["nombre", 42],
  ])("hôte invalide (%s) : unknown, sans appeler la base", async (_nom, valeur) => {
    const { resolve, fetchTheme } = banc();
    expect(await resolve(valeur)).toEqual({ status: "unknown" });
    expect(fetchTheme).not.toHaveBeenCalled();
  });
});

describe("cache", () => {
  it("le deuxième appel ne touche pas la base", async () => {
    const { resolve, fetchTheme } = banc();
    await resolve("vdh.localhost");
    await resolve("vdh.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(1);
  });

  it("des écritures différentes de la même adresse partagent une seule entrée", async () => {
    const { resolve, fetchTheme } = banc();
    await resolve("VDH.localhost:3000");
    await resolve("vdh.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(1);
  });

  it("garde une communauté trouvée 60 s, puis la cherche de nouveau", async () => {
    const { resolve, fetchTheme, avancer } = banc();
    await resolve("vdh.localhost");
    avancer(59_999);
    await resolve("vdh.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(1);
    avancer(2);
    await resolve("vdh.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(2);
  });

  it("garde « inconnu » seulement 10 s, bien moins qu'une communauté trouvée", async () => {
    const { resolve, fetchTheme, avancer } = banc({
      fetchTheme: async (hote) => (hote === "vdh.localhost" ? [VDH] : []),
    });
    await resolve("vdh.localhost");
    await resolve("nouveau.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(2);

    avancer(9_000);
    await resolve("nouveau.localhost");
    await resolve("vdh.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(2); // les deux sont encore gardés

    avancer(2_000); // 11 s : « inconnu » a expiré, la communauté trouvée non
    await resolve("nouveau.localhost");
    await resolve("vdh.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(3);
  });

  it("ne garde jamais une erreur : dès que la base répond, on le voit", async () => {
    let enPanne = true;
    const { resolve, fetchTheme } = banc({
      fetchTheme: async () => {
        if (enPanne) throw new Error("panne");
        return [VDH];
      },
    });
    expect(await resolve("vdh.localhost")).toEqual({ status: "error" });
    enPanne = false;
    expect(await resolve("vdh.localhost")).toMatchObject({ status: "found" });
    expect(fetchTheme).toHaveBeenCalledTimes(2);
  });

  it("une erreur levée tout de suite (non asynchrone) ne reste pas coincée", async () => {
    let enPanne = true;
    const { resolve } = banc({
      fetchTheme: (() => {
        if (enPanne) throw new Error("panne immédiate");
        return Promise.resolve([VDH]);
      }) as FetchTheme,
    });
    expect(await resolve("vdh.localhost")).toEqual({ status: "error" });
    enPanne = false;
    expect(await resolve("vdh.localhost")).toMatchObject({ status: "found" });
  });

  it("un journal qui plante ne fait pas planter la recherche", async () => {
    const resolve = createCommunityResolver({
      fetchTheme: async () => {
        throw new Error("panne");
      },
      onError: () => {
        throw new Error("le journal plante aussi");
      },
    });
    expect(await resolve("vdh.localhost")).toEqual({ status: "error" });
  });
});

describe("taille limitée", () => {
  it("fait sortir le plus ancien quand la limite est dépassée", async () => {
    const { resolve, fetchTheme } = banc({ maxEntries: 2 });
    await resolve("a.localhost");
    await resolve("b.localhost");
    await resolve("c.localhost"); // a sort
    expect(fetchTheme).toHaveBeenCalledTimes(3);
    await resolve("b.localhost");
    await resolve("c.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(3); // b et c sont gardés
    await resolve("a.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(4); // a a été oublié
  });

  it("fait sortir le moins RÉCEMMENT utilisé, pas le plus ancien créé", async () => {
    const { resolve, fetchTheme } = banc({ maxEntries: 2 });
    await resolve("a.localhost");
    await resolve("b.localhost");
    await resolve("a.localhost"); // a vient de servir : b devient le plus ancien
    await resolve("c.localhost"); // b sort
    expect(fetchTheme).toHaveBeenCalledTimes(3);
    await resolve("a.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(3); // a est resté
    await resolve("b.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(4); // b a été oublié
  });

  it("ne grossit pas sans fin quand quelqu'un envoie mille hôtes différents", async () => {
    const { resolve, fetchTheme } = banc({ maxEntries: 50, fetchTheme: async () => [] });
    for (let i = 0; i < 1000; i++) {
      await resolve(`hote-${i}.localhost`);
    }
    expect(fetchTheme).toHaveBeenCalledTimes(1000);
    await resolve("hote-999.localhost"); // le dernier est encore gardé
    expect(fetchTheme).toHaveBeenCalledTimes(1000);
    await resolve("hote-0.localhost"); // le premier est oublié
    expect(fetchTheme).toHaveBeenCalledTimes(1001);
  });
});

describe("appels simultanés", () => {
  it("cinq appels en même temps pour le même hôte ne font qu'une requête", async () => {
    const { resolve, fetchTheme } = banc();
    const reponses = await Promise.all(Array.from({ length: 5 }, () => resolve("vdh.localhost")));
    expect(fetchTheme).toHaveBeenCalledTimes(1);
    expect(new Set(reponses.map((r) => JSON.stringify(r))).size).toBe(1);
  });

  it("des hôtes différents font des requêtes différentes", async () => {
    const { resolve, fetchTheme } = banc();
    await Promise.all([resolve("a.localhost"), resolve("b.localhost")]);
    expect(fetchTheme).toHaveBeenCalledTimes(2);
  });

  it("partage aussi l'erreur, puis réessaie ensuite", async () => {
    let enPanne = true;
    const { resolve, fetchTheme } = banc({
      fetchTheme: async () => {
        if (enPanne) throw new Error("panne");
        return [VDH];
      },
    });
    const pendant = await Promise.all([resolve("vdh.localhost"), resolve("vdh.localhost")]);
    expect(pendant).toEqual([{ status: "error" }, { status: "error" }]);
    expect(fetchTheme).toHaveBeenCalledTimes(1);
    enPanne = false;
    expect(await resolve("vdh.localhost")).toMatchObject({ status: "found" });
    expect(fetchTheme).toHaveBeenCalledTimes(2);
  });
});

describe("réponse inattendue de la base", () => {
  it.each([
    ["deux lignes", [VDH, VDH]],
    ["couleur invalide", [{ ...VDH, primary_color: "rouge" }]],
    ["colonne manquante", [{ id: VDH.id }]],
    ["pas une liste", VDH],
    ["nul", null],
    ["logo qui remonte dans les dossiers", [{ ...VDH, logo_path: "../secret.png" }]],
  ])("%s : error, et rien n'est gardé", async (_nom, reponse) => {
    const { resolve, fetchTheme, onError } = banc({ fetchTheme: async () => reponse });
    expect(await resolve("vdh.localhost")).toEqual({ status: "error" });
    expect(onError).toHaveBeenCalledTimes(1);
    await resolve("vdh.localhost");
    expect(fetchTheme).toHaveBeenCalledTimes(2);
  });
});

// ---------------------------------------------------------------------------
// Lot P1 · Dernière valeur connue en cas de panne, et cache partagé entre instances
// ---------------------------------------------------------------------------

// Un faux cache partagé (comme le Runtime Cache de Vercel), qui garde ce qu'on y écrit
function fauxCachePartage() {
  const donnees = new Map<string, unknown>();
  const cache: SharedCommunityCache & { donnees: Map<string, unknown> } = {
    donnees,
    get: vi.fn(async (cle: string) => donnees.get(cle) ?? null),
    set: vi.fn(async (cle: string, valeur: unknown) => {
      donnees.set(cle, valeur);
    }),
    delete: vi.fn(async (cle: string) => {
      donnees.delete(cle);
    }),
  };
  return cache;
}

// Un résolveur avec horloge manuelle, base remplaçable à chaud et cache partagé facultatif
function bancP1(options: { shared?: SharedCommunityCache; sharedTimeoutMs?: number } = {}) {
  let maintenant = 1_000_000;
  let reponse: () => Promise<unknown> = async () => [VDH];
  const fetchTheme = vi.fn<FetchTheme>(() => reponse());
  const onError = vi.fn();
  const onStale = vi.fn();
  const resolve = createCommunityResolver({
    fetchTheme,
    shared: options.shared,
    sharedTimeoutMs: options.sharedTimeoutMs,
    now: () => maintenant,
    onError,
    onStale,
  });
  return {
    resolve,
    fetchTheme,
    onError,
    onStale,
    avancer: (ms: number) => {
      maintenant += ms;
    },
    maintenant: () => maintenant,
    base: (nouvelle: () => Promise<unknown>) => {
      reponse = nouvelle;
    },
  };
}

const PANNE = async () => {
  throw new Error("délai dépassé");
};

describe("panne de la base : dernière valeur connue (sans cache partagé)", () => {
  it("sert la dernière communauté trouvée si la base échoue après sa fraîcheur", async () => {
    const b = bancP1();
    expect(await b.resolve("vdh.localhost")).toMatchObject({ status: "found" });
    b.avancer(61_000);
    b.base(PANNE);
    expect(await b.resolve("vdh.localhost")).toMatchObject({
      status: "found",
      community: { id: VDH.id },
    });
    expect(b.onError).toHaveBeenCalledTimes(1);
    expect(b.onStale).toHaveBeenCalledWith("vdh.localhost");
  });

  it("au-delà de 10 minutes de retard, la panne redevient une erreur (503)", async () => {
    const b = bancP1();
    await b.resolve("vdh.localhost");
    b.avancer(60_000 + 600_000 + 1);
    b.base(PANNE);
    expect(await b.resolve("vdh.localhost")).toEqual({ status: "error" });
    expect(b.onStale).not.toHaveBeenCalled();
  });

  it("une réponse « inconnu » n'est jamais servie en secours : la panne reste une erreur", async () => {
    const b = bancP1();
    b.base(async () => []);
    expect(await b.resolve("inconnu.localhost")).toEqual({ status: "unknown" });
    b.avancer(11_000);
    b.base(PANNE);
    expect(await b.resolve("inconnu.localhost")).toEqual({ status: "error" });
  });

  it("un domaine désactivé (la base dit « inconnu ») n'est plus jamais servi, même pendant une panne", async () => {
    const b = bancP1();
    await b.resolve("vdh.localhost");
    b.avancer(61_000);
    b.base(async () => []);
    expect(await b.resolve("vdh.localhost")).toEqual({ status: "unknown" });
    b.avancer(11_000);
    b.base(PANNE);
    expect(await b.resolve("vdh.localhost")).toEqual({ status: "error" });
  });

  it("la valeur de secours d'un domaine n'est jamais servie à un autre domaine", async () => {
    const b = bancP1();
    await b.resolve("vdh.localhost");
    b.avancer(61_000);
    b.base(PANNE);
    expect(await b.resolve("autre-eglise.localhost")).toEqual({ status: "error" });
  });

  it("dès que la base répond de nouveau, la réponse fraîche remplace la valeur de secours", async () => {
    const b = bancP1();
    await b.resolve("vdh.localhost");
    b.avancer(61_000);
    b.base(PANNE);
    await b.resolve("vdh.localhost");
    b.base(async () => [{ ...VDH, name: "Nouveau nom" }]);
    expect(await b.resolve("vdh.localhost")).toMatchObject({
      status: "found",
      community: { name: "Nouveau nom" },
    });
  });
});

describe("cache partagé entre instances", () => {
  it("une communauté trouvée est écrite dans le cache partagé, avec son domaine, pour 11 minutes", async () => {
    const partage = fauxCachePartage();
    const b = bancP1({ shared: partage });
    await b.resolve("vdh.localhost");
    expect(partage.set).toHaveBeenCalledWith(
      sharedCommunityKey("vdh.localhost"),
      { v: 1, host: "vdh.localhost", row: VDH, freshUntil: b.maintenant() + 60_000 },
      { ttl: 660 },
    );
  });

  it("une autre instance lit le cache partagé au lieu de la base", async () => {
    const partage = fauxCachePartage();
    const premiere = bancP1({ shared: partage });
    await premiere.resolve("vdh.localhost");
    const seconde = bancP1({ shared: partage });
    expect(await seconde.resolve("vdh.localhost")).toMatchObject({
      status: "found",
      community: { id: VDH.id },
    });
    expect(seconde.fetchTheme).not.toHaveBeenCalled();
  });

  it("« inconnu » n'est jamais écrit dans le cache partagé", async () => {
    const partage = fauxCachePartage();
    const b = bancP1({ shared: partage });
    b.base(async () => []);
    expect(await b.resolve("inconnu.localhost")).toEqual({ status: "unknown" });
    expect(partage.set).not.toHaveBeenCalled();
  });

  it("une entrée partagée périmée sert de secours sur une instance neuve si la base échoue", async () => {
    const partage = fauxCachePartage();
    const premiere = bancP1({ shared: partage });
    await premiere.resolve("vdh.localhost");
    const neuve = bancP1({ shared: partage });
    neuve.avancer(61_000);
    neuve.base(PANNE);
    expect(await neuve.resolve("vdh.localhost")).toMatchObject({
      status: "found",
      community: { id: VDH.id },
    });
    expect(neuve.onStale).toHaveBeenCalledWith("vdh.localhost");
  });

  it("une entrée partagée périmée ne remplace pas la base quand elle répond", async () => {
    const partage = fauxCachePartage();
    await bancP1({ shared: partage }).resolve("vdh.localhost");
    const neuve = bancP1({ shared: partage });
    neuve.avancer(61_000);
    neuve.base(async () => [{ ...VDH, name: "Nouveau nom" }]);
    expect(await neuve.resolve("vdh.localhost")).toMatchObject({
      community: { name: "Nouveau nom" },
    });
    expect(neuve.fetchTheme).toHaveBeenCalledTimes(1);
  });

  it("domaine désactivé : l'entrée partagée est supprimée, puis une panne donne une erreur", async () => {
    const partage = fauxCachePartage();
    await bancP1({ shared: partage }).resolve("vdh.localhost");
    const neuve = bancP1({ shared: partage });
    neuve.avancer(61_000);
    neuve.base(async () => []);
    expect(await neuve.resolve("vdh.localhost")).toEqual({ status: "unknown" });
    expect(partage.delete).toHaveBeenCalledWith(sharedCommunityKey("vdh.localhost"));
    const autre = bancP1({ shared: partage });
    autre.avancer(61_000);
    autre.base(PANNE);
    expect(await autre.resolve("vdh.localhost")).toEqual({ status: "error" });
  });

  it("une entrée partagée qui porte un AUTRE domaine est ignorée (jamais une église servie à une autre)", async () => {
    const partage = fauxCachePartage();
    partage.donnees.set(sharedCommunityKey("autre-eglise.localhost"), {
      v: 1,
      host: "vdh.localhost",
      row: VDH,
      freshUntil: Number.MAX_SAFE_INTEGER,
    });
    const b = bancP1({ shared: partage });
    b.base(async () => []);
    expect(await b.resolve("autre-eglise.localhost")).toEqual({ status: "unknown" });
    expect(b.fetchTheme).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["version inconnue", { v: 2, host: "vdh.localhost", row: VDH, freshUntil: 9e15 }],
    [
      "ligne invalide",
      { v: 1, host: "vdh.localhost", row: { ...VDH, primary_color: "rouge" }, freshUntil: 9e15 },
    ],
    [
      "logo qui remonte dans les dossiers",
      { v: 1, host: "vdh.localhost", row: { ...VDH, logo_path: "../x.png" }, freshUntil: 9e15 },
    ],
    ["pas un objet", "vdh"],
  ])("entrée partagée invalide (%s) : ignorée, la base décide", async (_nom, entree) => {
    const partage = fauxCachePartage();
    partage.donnees.set(sharedCommunityKey("vdh.localhost"), entree);
    const b = bancP1({ shared: partage });
    b.base(async () => [{ ...VDH, name: "Depuis la base" }]);
    expect(await b.resolve("vdh.localhost")).toMatchObject({
      community: { name: "Depuis la base" },
    });
    expect(b.fetchTheme).toHaveBeenCalledTimes(1);
  });

  it("une fraîcheur aberrante dans le cache partagé est ramenée à 60 s", async () => {
    const partage = fauxCachePartage();
    partage.donnees.set(sharedCommunityKey("vdh.localhost"), {
      v: 1,
      host: "vdh.localhost",
      row: VDH,
      freshUntil: Number.MAX_SAFE_INTEGER,
    });
    const b = bancP1({ shared: partage });
    await b.resolve("vdh.localhost");
    partage.donnees.clear();
    b.avancer(61_000);
    await b.resolve("vdh.localhost");
    expect(b.fetchTheme).toHaveBeenCalledTimes(1);
  });

  it("un cache partagé en panne ne casse rien : la base répond", async () => {
    const partage: SharedCommunityCache = {
      get: async () => {
        throw new Error("cache indisponible");
      },
      set: async () => {
        throw new Error("cache indisponible");
      },
      delete: async () => {
        throw new Error("cache indisponible");
      },
    };
    const b = bancP1({ shared: partage });
    expect(await b.resolve("vdh.localhost")).toMatchObject({ status: "found" });
  });

  it("un cache partagé qui lève une erreur sans promesse ne casse rien non plus", async () => {
    const partage: SharedCommunityCache = {
      get: () => {
        throw new Error("synchrone");
      },
      set: () => {
        throw new Error("synchrone");
      },
      delete: () => {
        throw new Error("synchrone");
      },
    };
    const b = bancP1({ shared: partage });
    expect(await b.resolve("vdh.localhost")).toMatchObject({ status: "found" });
  });

  it("un cache partagé qui ne répond pas est abandonné après le délai, sans bloquer la page", async () => {
    vi.useFakeTimers();
    try {
      const partage: SharedCommunityCache = {
        get: () => new Promise(() => {}),
        set: () => new Promise(() => {}),
        delete: () => new Promise(() => {}),
      };
      const b = bancP1({ shared: partage, sharedTimeoutMs: 200 });
      const resultat = b.resolve("vdh.localhost");
      await vi.advanceTimersByTimeAsync(200); // la lecture abandonnée
      await vi.advanceTimersByTimeAsync(200); // l'écriture abandonnée
      expect(await resultat).toMatchObject({ status: "found" });
      expect(b.fetchTheme).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("une rafale de requêtes simultanées ne fait qu'une lecture partagée et une seule requête", async () => {
    const partage = fauxCachePartage();
    const b = bancP1({ shared: partage });
    await Promise.all(Array.from({ length: 5 }, () => b.resolve("vdh.localhost")));
    expect(partage.get).toHaveBeenCalledTimes(1);
    expect(b.fetchTheme).toHaveBeenCalledTimes(1);
  });
});
