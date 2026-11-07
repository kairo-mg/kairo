// Test d'intégration : getCommunityByHost et getCell contre la VRAIE base locale (et ses données de test).
// Les tests avec de fausses données ne prouvent pas que la fonction SQL et ce code parlent le même langage.
//
// Comment lancer, depuis la racine :  pnpm supabase start  puis  pnpm db:reset  puis  pnpm test:integration
//
// Si la base n'est pas là :
//   - en local, les tests sont IGNORÉS (on peut travailler sans Docker) ;
//   - en CI, ils ÉCHOUENT : une CI verte sans la base ne prouverait rien.
import type { TestContext } from "vitest";
import { describe, expect, it } from "vitest";
import { getCell } from "./cells";
import { getCommunityByHost } from "./community";

// Ce paquet n'a volontairement ni les types du DOM ni ceux de Node (ils cacheraient du code incompatible avec
// l'Edge) : on déclare ici, pour ce seul test, le peu dont il a besoin.
type Reponse = { status: number; headers: { get(nom: string): string | null } };
const globale = globalThis as unknown as {
  process?: { env?: Record<string, string | undefined> };
  fetch: (
    adresse: string,
    options?: { headers?: Record<string, string>; signal?: unknown },
  ) => Promise<Reponse>;
  AbortSignal: { timeout(ms: number): unknown };
};
const fetch = globale.fetch;
const env = globale.process?.env ?? {};
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const enCI = env.CI === "true" || env.CI === "1";

async function baseDisponible(): Promise<boolean> {
  if (!url || !key) return false;
  try {
    const reponse = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: key },
      signal: globale.AbortSignal.timeout(3000),
    });
    return reponse.status < 500;
  } catch {
    return false;
  }
}

async function exigerBase(ctx: TestContext): Promise<void> {
  if (await baseDisponible()) return;
  if (enCI) {
    throw new Error(
      "CI : la base Supabase n'est pas joignable. Démarrer supabase, charger les données de test (db reset), " +
        "puis définir NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }
  ctx.skip("la base locale ne tourne pas (pnpm supabase start)");
}

describe("avec la vraie base locale", () => {
  it("vdh.localhost : Vases d'honneur, couleur de la charte, logo", async (ctx) => {
    await exigerBase(ctx);
    const reponse = await getCommunityByHost("vdh.localhost");
    expect(reponse.status).toBe("found");
    if (reponse.status !== "found") return;
    expect(reponse.community.name).toBe("Vases d'honneur");
    expect(reponse.community.primaryColor).toBe("#006C69");
    expect(reponse.community.defaultLocale).toBe("fr");
    expect(reponse.community.logoPath).toMatch(/^communities\/.+\/logo\.png$/);
  });

  it("eglise-test.localhost : une autre apparence et pas de logo", async (ctx) => {
    await exigerBase(ctx);
    const reponse = await getCommunityByHost("eglise-test.localhost");
    expect(reponse.status).toBe("found");
    if (reponse.status !== "found") return;
    expect(reponse.community.primaryColor).not.toBe("#006C69");
    expect(reponse.community.logoPath).toBeNull();
  });

  it("majuscules et port : la même communauté", async (ctx) => {
    await exigerBase(ctx);
    const simple = await getCommunityByHost("vdh.localhost");
    const sale = await getCommunityByHost("VDH.localhost:3000");
    expect(sale).toEqual(simple);
  });

  it("un domaine inconnu : unknown", async (ctx) => {
    await exigerBase(ctx);
    expect(await getCommunityByHost("inconnu.localhost")).toEqual({ status: "unknown" });
  });

  it("le logo trouvé existe dans le compartiment public", async (ctx) => {
    await exigerBase(ctx);
    const reponse = await getCommunityByHost("vdh.localhost");
    if (reponse.status !== "found" || reponse.community.logoPath === null) {
      throw new Error("vdh.localhost devrait avoir un logo");
    }
    const logo = await fetch(
      `${url}/storage/v1/object/public/branding/${reponse.community.logoPath}`,
    );
    expect(logo.status).toBe(200);
    expect(logo.headers.get("content-type")).toBe("image/png");
  });

  it("getCell renvoie un client qui parle à la base de ca-central", async (ctx) => {
    await exigerBase(ctx);
    const client = getCell({ id: "0c000000-0000-4000-8000-000000000001", cell: "ca-central" });
    const { data, error } = await client.rpc("get_community_theme", { p_host: "vdh.localhost" });
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });
});
