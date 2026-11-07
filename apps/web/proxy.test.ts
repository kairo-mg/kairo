import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { config, proxy } from "./proxy";

// La décision (« serve », « unknown », « unavailable ») est testée dans packages/core. Ici on teste ce que le
// proxy en fait : les codes, les en-têtes, la réécriture. On remplace donc routeByHost par une fausse décision.
const { routeByHost } = vi.hoisted(() => ({ routeByHost: vi.fn() }));
vi.mock("@kairo/core", () => ({ routeByHost }));

const COMMUNAUTE = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logoPath: null,
  primaryColor: null,
  defaultLocale: "fr" as const,
};

function requete(url: string, host: string | null, headers: Record<string, string> = {}) {
  return new NextRequest(url, { headers: { ...(host === null ? {} : { host }), ...headers } });
}

beforeEach(() => {
  routeByHost.mockReset();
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
  ])("ne passe pas par le proxy : %s", (chemin) => {
    expect(passe(chemin)).toBe(false);
  });
});
