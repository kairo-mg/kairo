import { describe, expect, it, vi } from "vitest";
import type { CommunityLookup } from "./community";
import { decideRouting, resolveFallbackHost } from "./routing";

const COMMUNAUTE = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logoPath: null,
  primaryColor: "#006C69",
  defaultLocale: "fr" as const,
  theme: {},
};

const trouvee: CommunityLookup = { status: "found", community: COMMUNAUTE };

function banc(reponse: CommunityLookup) {
  const lookup = vi.fn<(host: unknown) => Promise<CommunityLookup>>(async () => reponse);
  return { lookup };
}

describe("decideRouting", () => {
  it("serve : une communauté active", async () => {
    const { lookup } = banc(trouvee);
    expect(await decideRouting("vdh.localhost:3000", lookup, null)).toEqual({
      kind: "serve",
      community: COMMUNAUTE,
    });
    expect(lookup).toHaveBeenCalledExactlyOnceWith("vdh.localhost");
  });

  it("unknown : aucune communauté ne correspond", async () => {
    const { lookup } = banc({ status: "unknown" });
    expect(await decideRouting("inconnu.localhost", lookup, null)).toEqual({ kind: "unknown" });
  });

  it("unavailable : une panne n'est JAMAIS « inconnu »", async () => {
    const { lookup } = banc({ status: "error" });
    expect(await decideRouting("vdh.localhost", lookup, null)).toEqual({ kind: "unavailable" });
  });

  it.each([null, undefined, "", "[::1]:3000", "église.example", "a b"])(
    "adresse absente ou invalide (%s) : unknown, sans interroger la base",
    async (hote) => {
      const { lookup } = banc(trouvee);
      expect(await decideRouting(hote, lookup, "vdh.localhost")).toEqual({ kind: "unknown" });
      expect(lookup).not.toHaveBeenCalled();
    },
  );

  describe("repli local", () => {
    it.each(["localhost", "localhost:3000", "LOCALHOST:3000", "127.0.0.1", "127.0.0.1:3000"])(
      "%s utilise la communauté de repli",
      async (hote) => {
        const { lookup } = banc(trouvee);
        await decideRouting(hote, lookup, "vdh.localhost");
        expect(lookup).toHaveBeenCalledExactlyOnceWith("vdh.localhost");
      },
    );

    it.each([
      "inconnu.localhost",
      "eglise-test.localhost",
      "vdh.localhost",
      "exemple.com",
      "localhost.exemple.com",
    ])("%s n'est JAMAIS rattrapé par le repli", async (hote) => {
      const { lookup } = banc({ status: "unknown" });
      await decideRouting(hote, lookup, "vdh.localhost");
      expect(lookup).toHaveBeenCalledExactlyOnceWith(hote);
    });

    it("sans repli configuré, localhost est une adresse comme une autre", async () => {
      const { lookup } = banc({ status: "unknown" });
      expect(await decideRouting("localhost:3000", lookup, null)).toEqual({ kind: "unknown" });
      expect(lookup).toHaveBeenCalledExactlyOnceWith("localhost");
    });
  });
});

describe("resolveFallbackHost", () => {
  const dev = { NODE_ENV: "development", DEV_FALLBACK_HOST: "vdh.localhost" };

  it("s'ouvre en développement, hors Vercel, avec une adresse valide", () => {
    expect(resolveFallbackHost(dev)).toBe("vdh.localhost");
  });

  it("nettoie l'adresse (majuscules, port)", () => {
    expect(resolveFallbackHost({ ...dev, DEV_FALLBACK_HOST: "VDH.localhost:3000" })).toBe(
      "vdh.localhost",
    );
  });

  it.each([
    ["production", { ...dev, NODE_ENV: "production" }],
    ["test", { ...dev, NODE_ENV: "test" }],
    ["NODE_ENV absent", { DEV_FALLBACK_HOST: "vdh.localhost" }],
    ["NODE_ENV inattendu", { ...dev, NODE_ENV: "Development" }],
    ["Vercel (aperçu)", { ...dev, VERCEL_ENV: "preview" }],
    ["Vercel (production)", { ...dev, VERCEL_ENV: "production" }],
    ["Vercel (variable VERCEL)", { ...dev, VERCEL: "1" }],
    ["variable absente", { NODE_ENV: "development" }],
    ["variable vide", { ...dev, DEV_FALLBACK_HOST: "" }],
    ["adresse invalide", { ...dev, DEV_FALLBACK_HOST: "pas une adresse!" }],
    ["adresse accentuée", { ...dev, DEV_FALLBACK_HOST: "église.example" }],
  ])("reste FERMÉ : %s", (_nom, env) => {
    expect(resolveFallbackHost(env)).toBeNull();
  });
});
