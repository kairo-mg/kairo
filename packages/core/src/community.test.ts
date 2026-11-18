import { describe, expect, it, vi } from "vitest";
import { createCommunityResolver, type FetchTheme } from "./community";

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
