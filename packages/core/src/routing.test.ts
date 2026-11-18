import { describe, expect, it, vi } from "vitest";
import type { CommunityLookup } from "./community";
import {
  decideRouting,
  resolveFallbackHost,
  resolvePreviewRule,
  type PreviewRule,
} from "./routing";

const COMMUNAUTE = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logoPath: null,
  primaryColor: "#006C69",
  defaultLocale: "fr" as const,
  cell: "ca-central",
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

// Un déploiement d'aperçu tel que Vercel le décrit
const apercu = {
  VERCEL_ENV: "preview",
  VERCEL_URL: "kairo-web-abc123-kairo-mg.vercel.app",
  VERCEL_BRANCH_URL: "kairo-web-git-feat-v01-14-kairo-mg.vercel.app",
  VERCEL_PROJECT_PRODUCTION_URL: "kairo-web.vercel.app",
  PREVIEW_COMMUNITY_HOST: "eglise-test.preview.kairo.app",
};

describe("resolvePreviewRule : autorisé", () => {
  it("donne les deux adresses du déploiement et la communauté à montrer", () => {
    const regle = resolvePreviewRule(apercu);
    expect(regle?.communityHost).toBe("eglise-test.preview.kairo.app");
    expect([...(regle?.hosts ?? [])].sort()).toEqual([
      "kairo-web-abc123-kairo-mg.vercel.app",
      "kairo-web-git-feat-v01-14-kairo-mg.vercel.app",
    ]);
  });

  it("normalise les majuscules du domaine de la communauté", () => {
    expect(
      resolvePreviewRule({ ...apercu, PREVIEW_COMMUNITY_HOST: "Eglise-Test.Preview.Kairo.app" })
        ?.communityHost,
    ).toBe("eglise-test.preview.kairo.app");
  });

  it("une seule adresse suffit", () => {
    const sansBranche = { ...apercu, VERCEL_BRANCH_URL: undefined };
    expect([...(resolvePreviewRule(sansBranche)?.hosts ?? [])]).toEqual([apercu.VERCEL_URL]);
  });
});

describe("resolvePreviewRule : refusé", () => {
  it.each([
    ["production", { VERCEL_ENV: "production" }],
    ["development", { VERCEL_ENV: "development" }],
    ["VERCEL_ENV absent (hors Vercel)", { VERCEL_ENV: undefined }],
    ["VERCEL_ENV avec une majuscule", { VERCEL_ENV: "Preview" }],
    ["PREVIEW_COMMUNITY_HOST absent", { PREVIEW_COMMUNITY_HOST: undefined }],
    ["PREVIEW_COMMUNITY_HOST invalide", { PREVIEW_COMMUNITY_HOST: "pas un domaine/../" }],
    ["PREVIEW_COMMUNITY_HOST vide", { PREVIEW_COMMUNITY_HOST: "" }],
  ])("est fermée : %s", (_cas, changement) => {
    expect(resolvePreviewRule({ ...apercu, ...changement })).toBeNull();
  });

  it("est fermée en production MÊME avec toutes les autres variables", () => {
    expect(resolvePreviewRule({ ...apercu, VERCEL_ENV: "production" })).toBeNull();
  });

  it("ignore une adresse du déploiement qui n'est pas en .vercel.app", () => {
    const regle = resolvePreviewRule({
      ...apercu,
      VERCEL_URL: "eglise.example.com",
      VERCEL_BRANCH_URL: undefined,
    });
    expect(regle).toBeNull();
  });

  it("refuse « .vercel.app » seul, et un nom qui le contient sans le terminer", () => {
    expect(
      resolvePreviewRule({ ...apercu, VERCEL_URL: ".vercel.app", VERCEL_BRANCH_URL: undefined }),
    ).toBeNull();
    expect(
      resolvePreviewRule({
        ...apercu,
        VERCEL_URL: "x.vercel.app.evil.com",
        VERCEL_BRANCH_URL: undefined,
      }),
    ).toBeNull();
  });

  it("n'accepte jamais le domaine de production, même s'il termine par .vercel.app", () => {
    const regle = resolvePreviewRule({
      ...apercu,
      VERCEL_URL: apercu.VERCEL_PROJECT_PRODUCTION_URL,
    });
    expect(regle?.hosts.has(apercu.VERCEL_PROJECT_PRODUCTION_URL)).toBe(false);
  });
});

describe("decideRouting avec la règle d'aperçu", () => {
  const regle = resolvePreviewRule(apercu) as PreviewRule;

  it("l'adresse du déploiement montre la communauté de test", async () => {
    const { lookup } = banc(trouvee);
    const decision = await decideRouting(apercu.VERCEL_URL, lookup, null, regle);
    expect(decision.kind).toBe("serve");
    expect(lookup).toHaveBeenCalledExactlyOnceWith("eglise-test.preview.kairo.app");
  });

  it("l'adresse de la branche aussi, avec ou sans majuscules", async () => {
    const { lookup } = banc(trouvee);
    await decideRouting(apercu.VERCEL_BRANCH_URL.toUpperCase(), lookup, null, regle);
    expect(lookup).toHaveBeenCalledExactlyOnceWith("eglise-test.preview.kairo.app");
  });

  it.each([
    "autre-projet-abc-kairo-mg.vercel.app", // un autre projet de la même équipe
    "kairo-web-abc123-autre-equipe.vercel.app", // une autre équipe
    "kairo-web.vercel.app", // le domaine de production
    "inconnu.example.com",
  ])("%s reste « Adresse inconnue » : la base est interrogée avec SON adresse", async (hote) => {
    const { lookup } = banc({ status: "unknown" });
    expect(await decideRouting(hote, lookup, null, regle)).toEqual({ kind: "unknown" });
    expect(lookup).toHaveBeenCalledExactlyOnceWith(hote);
  });

  it("une vraie communauté garde sa propre adresse", async () => {
    const { lookup } = banc(trouvee);
    await decideRouting("vdh.localhost", lookup, null, regle);
    expect(lookup).toHaveBeenCalledExactlyOnceWith("vdh.localhost");
  });

  it("sans règle (production), l'adresse du déploiement est inconnue", async () => {
    const { lookup } = banc({ status: "unknown" });
    expect(await decideRouting(apercu.VERCEL_URL, lookup, null, null)).toEqual({ kind: "unknown" });
    expect(lookup).toHaveBeenCalledExactlyOnceWith(apercu.VERCEL_URL);
  });

  it("une panne reste une panne, jamais « Adresse inconnue »", async () => {
    const { lookup } = banc({ status: "error" });
    expect(await decideRouting(apercu.VERCEL_URL, lookup, null, regle)).toEqual({
      kind: "unavailable",
    });
  });
});
