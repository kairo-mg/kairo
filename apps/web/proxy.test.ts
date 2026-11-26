import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config, proxy } from "./proxy";

// La décision (« serve », « unknown », « unavailable ») est testée dans packages/core. Ici on teste ce que le
// proxy en fait : les codes, les en-têtes, la réécriture. On remplace donc routeByHost par une fausse décision.
const { routeByHost, getCellConfig, isLocalHost, createSessionClient } = vi.hoisted(() => ({
  routeByHost: vi.fn(),
  getCellConfig: vi.fn(() => ({ url: "http://127.0.0.1:54321", publishableKey: "cle-publique" })),
  isLocalHost: vi.fn(() => true),
  createSessionClient: vi.fn(),
}));
vi.mock("@kairo/core", () => ({ routeByHost, getCellConfig, isLocalHost }));
// Le client avec session est remplacé : on vérifie ce que le proxy fait de ses cookies, pas Supabase Auth lui-même
// (le vrai parcours est testé contre la base locale, packages/core/src/session.integration.test.ts)
vi.mock("@kairo/db", () => ({ createSessionClient }));

const COMMUNAUTE = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logoPath: null,
  primaryColor: null,
  defaultLocale: "fr" as const,
  cell: "ca-central",
};

function requete(url: string, host: string | null, headers: Record<string, string> = {}) {
  return new NextRequest(url, { headers: { ...(host === null ? {} : { host }), ...headers } });
}

beforeEach(() => {
  routeByHost.mockReset();
  createSessionClient.mockReset();
});

describe("proxy", () => {
  it("laisse passer une communauté active, avec noindex", async () => {
    routeByHost.mockResolvedValue({ kind: "serve", community: COMMUNAUTE });
    const reponse = await proxy(requete("http://vdh.localhost:3000/", "vdh.localhost:3000"));
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("x-middleware-next")).toBe("1");
    expect(reponse.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("adresse inconnue : 404, page neutre, jamais gardé en cache, noindex", async () => {
    routeByHost.mockResolvedValue({ kind: "unknown" });
    const reponse = await proxy(
      requete("http://inconnu.localhost:3000/admin/fideles", "inconnu.localhost:3000"),
    );
    expect(reponse.status).toBe(404);
    expect(reponse.headers.get("x-middleware-rewrite")).toMatch(/\/adresse-inconnue$/);
    expect(reponse.headers.get("cache-control")).toBe("no-store");
    expect(reponse.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("panne : 503 avec Retry-After, page neutre « indisponible », jamais « adresse inconnue »", async () => {
    routeByHost.mockResolvedValue({ kind: "unavailable" });
    const reponse = await proxy(requete("http://vdh.localhost:3000/", "vdh.localhost:3000"));
    expect(reponse.status).toBe(503);
    expect(reponse.headers.get("retry-after")).toBe("30");
    expect(reponse.headers.get("x-middleware-rewrite")).toMatch(/\/indisponible$/);
    expect(reponse.headers.get("x-middleware-rewrite")).not.toMatch(/adresse-inconnue/);
    expect(reponse.headers.get("cache-control")).toBe("no-store");
    expect(reponse.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("la page neutre ne reprend pas la chaîne de requête (un jeton dans l'adresse ne la suit pas)", async () => {
    routeByHost.mockResolvedValue({ kind: "unknown" });
    const reponse = await proxy(
      requete("http://inconnu.localhost:3000/c/x?token=secret", "inconnu.localhost:3000"),
    );
    expect(reponse.headers.get("x-middleware-rewrite")).not.toContain("secret");
    expect(reponse.headers.get("x-middleware-rewrite")).not.toContain("?");
  });

  it("n'utilise que l'en-tête host, jamais x-forwarded-host", async () => {
    routeByHost.mockResolvedValue({ kind: "unknown" });
    await proxy(
      requete("http://inconnu.localhost:3000/", "inconnu.localhost:3000", {
        "x-forwarded-host": "vdh.localhost",
        forwarded: "host=vdh.localhost",
      }),
    );
    expect(routeByHost).toHaveBeenCalledOnce();
    expect(routeByHost.mock.calls[0]?.[0]).toBe("inconnu.localhost:3000");
  });

  it("sans en-tête host, transmet null (la décision répond « inconnu »)", async () => {
    routeByHost.mockResolvedValue({ kind: "unknown" });
    await proxy(requete("http://inconnu.localhost:3000/", null));
    expect(routeByHost.mock.calls[0]?.[0]).toBeNull();
  });

  it("OPTIONS : 204 immédiat, sans chercher la communauté ni rendre la page (P3-06)", async () => {
    const reponse = await proxy(
      new NextRequest("http://vdh.localhost:3000/", {
        method: "OPTIONS",
        headers: { host: "vdh.localhost:3000" },
      }),
    );
    expect(reponse.status).toBe(204);
    expect(reponse.headers.get("allow")).toBe("GET, HEAD, POST");
    expect(reponse.headers.get("x-middleware-next")).toBeNull();
    expect(reponse.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(routeByHost).not.toHaveBeenCalled();
    expect(createSessionClient).not.toHaveBeenCalled();
  });

  it("transmet l'environnement du processus (pour le repli local)", async () => {
    routeByHost.mockResolvedValue({ kind: "serve", community: COMMUNAUTE });
    await proxy(requete("http://localhost:3000/", "localhost:3000"));
    expect(routeByHost.mock.calls[0]?.[1]).toBe(process.env);
  });
});

describe("matcher", () => {
  const passe = (chemin: string) =>
    unstable_doesMiddlewareMatch({ config, url: `http://vdh.localhost:3000${chemin}` });

  it.each([
    "/",
    "/admin/fideles",
    "/c/saint-hyacinthe",
    "/api/v1/attendances",
    "/robots.txt",
    "/adresse-inconnue",
    "/api/sante/autre",
  ])("passe par le proxy : %s", (chemin) => {
    expect(passe(chemin)).toBe(true);
  });

  it.each([
    "/_next/static/chunks/app.js",
    "/_next/image",
    "/favicon.ico",
    "/logo.png",
    "/icons/icone.svg",
    "/polices/montserrat.woff2",
    "/api/sante",
  ])("ne passe pas par le proxy : %s", (chemin) => {
    expect(passe(chemin)).toBe(false);
  });
});

describe("proxy : rafraîchissement de la session (V02-01)", () => {
  // Un faux client : son getClaims écrit (ou non) des cookies par setAll, comme le fait @supabase/ssr
  function fauxClient(ecrire: { name: string; value: string }[] | "erreur") {
    createSessionClient.mockImplementation((_url, _cle, cookies) => ({
      auth: {
        getClaims: async () => {
          if (ecrire === "erreur") throw new Error("Auth ne répond pas");
          if (ecrire.length > 0) {
            cookies.setAll(
              ecrire.map((c) => ({
                ...c,
                options: { path: "/", httpOnly: true, sameSite: "lax" },
              })),
              { "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0" },
            );
          }
          return { data: null, error: null };
        },
      },
    }));
  }
  const avecCookie = { cookie: "sb-127-auth-token=ancien" };

  it("sans cookie de session : aucun appel à Supabase Auth", async () => {
    routeByHost.mockResolvedValue({ kind: "serve", community: COMMUNAUTE });
    const reponse = await proxy(requete("http://vdh.localhost:3000/", "vdh.localhost:3000"));
    expect(reponse.status).toBe(200);
    expect(createSessionClient).not.toHaveBeenCalled();
  });

  it("session renouvelée : le navigateur reçoit le nouveau cookie, et la réponse n'est pas mise en cache", async () => {
    routeByHost.mockResolvedValue({ kind: "serve", community: COMMUNAUTE });
    fauxClient([{ name: "sb-127-auth-token", value: "nouveau" }]);
    const reponse = await proxy(
      requete("http://vdh.localhost:3000/", "vdh.localhost:3000", avecCookie),
    );
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("x-middleware-next")).toBe("1");
    expect(reponse.cookies.get("sb-127-auth-token")?.value).toBe("nouveau");
    expect(reponse.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(reponse.headers.get("set-cookie")).not.toMatch(/Domain=/i);
    expect(reponse.headers.get("cache-control")).toMatch(/no-store/);
    expect(reponse.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("la page de cette requête voit aussi le nouveau cookie", async () => {
    routeByHost.mockResolvedValue({ kind: "serve", community: COMMUNAUTE });
    fauxClient([{ name: "sb-127-auth-token", value: "nouveau" }]);
    const reponse = await proxy(
      requete("http://vdh.localhost:3000/", "vdh.localhost:3000", avecCookie),
    );
    // Next transmet à la page les cookies modifiés de la requête par cet en-tête interne
    expect(reponse.headers.get("x-middleware-request-cookie")).toContain(
      "sb-127-auth-token=nouveau",
    );
  });

  it("la session est cherchée dans la cellule de LA communauté (décision 24)", async () => {
    routeByHost.mockResolvedValue({ kind: "serve", community: { ...COMMUNAUTE, cell: "eu-west" } });
    fauxClient([]);
    await proxy(requete("http://vdh.localhost:3000/", "vdh.localhost:3000", avecCookie));
    expect(getCellConfig).toHaveBeenLastCalledWith("eu-west");
  });

  it("Auth en panne : la page s'affiche quand même, sans session renouvelée", async () => {
    routeByHost.mockResolvedValue({ kind: "serve", community: COMMUNAUTE });
    fauxClient("erreur");
    const reponse = await proxy(
      requete("http://vdh.localhost:3000/", "vdh.localhost:3000", avecCookie),
    );
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("set-cookie")).toBeNull();
  });

  it.each([
    ["adresse inconnue", { kind: "unknown" }],
    ["base en panne", { kind: "unavailable" }],
  ])("%s : aucune session, même avec un cookie", async (_cas, decision) => {
    routeByHost.mockResolvedValue(decision);
    const reponse = await proxy(
      requete("http://inconnu.localhost:3000/", "inconnu.localhost:3000", avecCookie),
    );
    expect(createSessionClient).not.toHaveBeenCalled();
    expect(reponse.headers.get("set-cookie")).toBeNull();
  });
});
