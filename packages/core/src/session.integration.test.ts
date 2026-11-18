// Test d'intégration (V02-01) : le vrai parcours d'une session, contre la VRAIE base locale (Supabase Auth).
//   1. une personne se connecte : les cookies de session sont écrits, avec nos règles (HttpOnly, sans Domain...) ;
//   2. une NOUVELLE requête, avec ces cookies seulement, retrouve la personne (getClaims vérifie le jeton) ;
//   3. un cookie trafiqué ou absent ne donne aucune session.
// Le compte connexion@test.local est créé par supabase/seed.sql (fictif, local seulement).
//
// Comment lancer, depuis la racine :  pnpm supabase start  puis  pnpm db:reset  puis  pnpm test:integration
// Sans base : ignoré en local, ÉCHEC en CI (comme community.integration.test.ts).
import { createSessionClient, type SessionCookies } from "@kairo/db";
import type { TestContext } from "vitest";
import { describe, expect, it } from "vitest";
import { createCells } from "./cells";
import { toSessionUser } from "./session";

type Reponse = { status: number };
const globale = globalThis as unknown as {
  process?: { env?: Record<string, string | undefined> };
  fetch: (
    adresse: string,
    options?: { headers?: Record<string, string>; signal?: unknown },
  ) => Promise<Reponse>;
  AbortSignal: { timeout(ms: number): unknown };
};
const env = globale.process?.env ?? {};
const enCI = env.CI === "true" || env.CI === "1";

const COMPTE = {
  id: "ab000000-0000-4000-8000-000000000001",
  email: "connexion@test.local",
  motDePasse: "mot-de-passe-de-test-local",
};

async function exigerBase(ctx: TestContext): Promise<void> {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && key) {
    try {
      const reponse = await globale.fetch(`${url}/auth/v1/health`, {
        headers: { apikey: key },
        signal: globale.AbortSignal.timeout(3000),
      });
      if (reponse.status < 500) return;
    } catch {
      // la base ne répond pas : traité ci-dessous
    }
  }
  if (enCI)
    throw new Error("CI : la base Supabase locale n'est pas joignable (supabase start, db reset).");
  ctx.skip("la base locale ne tourne pas (pnpm supabase start)");
}

// Un « navigateur » minimal : un bocal de cookies, et ce que la réponse a écrit (cookies et en-têtes)
function bocal(initial: { name: string; value: string }[] = []) {
  const cookies = new Map(initial.map((c) => [c.name, c.value]));
  const ecrits: { name: string; value: string; options: Record<string, unknown> }[] = [];
  const entetes: Record<string, string> = {};
  const methodes: SessionCookies = {
    getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
    setAll: (liste, headers) => {
      for (const { name, value, options } of liste) {
        ecrits.push({ name, value, options: options as Record<string, unknown> });
        if (value === "") cookies.delete(name);
        else cookies.set(name, value);
      }
      Object.assign(entetes, headers);
    },
  };
  return { methodes, ecrits, entetes, contenu: () => methodes.getAll() };
}

// Le cookie de session : « base64- » suivi de la session en JSON, encodée en base64url. Le jeton d'accès (JWT) y
// est en trois parties : en-tête.contenu.signature. On remplace « sub » dans le contenu et on garde la signature.
const b64 = globalThis as unknown as { atob(s: string): string; btoa(s: string): string };
const versBase64url = (texte: string) =>
  b64.btoa(texte).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const depuisBase64url = (texte: string) =>
  b64.atob(
    texte
      .replaceAll("-", "+")
      .replaceAll("_", "/")
      .padEnd(Math.ceil(texte.length / 4) * 4, "="),
  );

function usurper(valeur: string, sub: string): string {
  if (!valeur.startsWith("base64-")) throw new Error("format de cookie inattendu");
  const session = JSON.parse(depuisBase64url(valeur.slice("base64-".length))) as {
    access_token: string;
  };
  const [entete, contenu, signature] = session.access_token.split(".");
  if (!entete || !contenu || !signature) throw new Error("jeton inattendu");
  const revendications = JSON.parse(depuisBase64url(contenu)) as Record<string, unknown>;
  revendications.sub = sub;
  session.access_token = `${entete}.${versBase64url(JSON.stringify(revendications))}.${signature}`;
  return `base64-${versBase64url(JSON.stringify(session))}`;
}

function client(cookies: SessionCookies) {
  // L'adresse et la clé PUBLIQUE de la cellule, par packages/core comme dans l'application (règle 9)
  const { url, publishableKey } = createCells(env).getCellConfig("ca-central");
  return createSessionClient(url, publishableKey, cookies, { secure: false });
}

describe("session (Supabase Auth, base locale)", () => {
  it("connexion : les cookies de session suivent nos règles, et la réponse n'est jamais mise en cache", async (ctx) => {
    await exigerBase(ctx);
    const navigateur = bocal();
    const { error } = await client(navigateur.methodes).auth.signInWithPassword({
      email: COMPTE.email,
      password: COMPTE.motDePasse,
    });
    expect(error).toBeNull();

    const session = navigateur.ecrits.filter((c) => c.name.startsWith("sb-") && c.value !== "");
    expect(session.length).toBeGreaterThan(0);
    for (const cookie of session) {
      expect(cookie.options.httpOnly, cookie.name).toBe(true);
      expect(cookie.options.sameSite, cookie.name).toBe("lax");
      expect(cookie.options.path, cookie.name).toBe("/");
      expect(cookie.options, cookie.name).not.toHaveProperty("domain");
    }
    expect(navigateur.entetes["Cache-Control"]).toMatch(/private/);
    expect(navigateur.entetes["Cache-Control"]).toMatch(/no-store/);
  });

  it("une nouvelle requête, avec ces cookies seulement, retrouve la personne (aal1)", async (ctx) => {
    await exigerBase(ctx);
    const premier = bocal();
    await client(premier.methodes).auth.signInWithPassword({
      email: COMPTE.email,
      password: COMPTE.motDePasse,
    });

    const suivant = bocal(premier.contenu());
    const { data, error } = await client(suivant.methodes).auth.getClaims();
    expect(error).toBeNull();
    expect(data?.claims.sub).toBe(COMPTE.id);
    expect(data?.claims.aal).toBe("aal1");
    // Notre lecture des revendications (toSessionUser) accepte bien celles d'un VRAI jeton de Supabase
    expect(toSessionUser(data?.claims)).toEqual({
      userId: COMPTE.id,
      aal: "aal1",
      sessionId: expect.any(String),
    });
  });

  it("sans cookie : aucune session", async (ctx) => {
    await exigerBase(ctx);
    const { data } = await client(bocal().methodes).auth.getClaims();
    expect(data).toBeNull();
  });

  it("un jeton trafiqué ne donne aucune session", async (ctx) => {
    await exigerBase(ctx);
    const premier = bocal();
    await client(premier.methodes).auth.signInWithPassword({
      email: COMPTE.email,
      password: COMPTE.motDePasse,
    });

    // On change l'identité (« sub ») dans le jeton du cookie, SANS pouvoir refaire sa signature : c'est ce que
    // tenterait quelqu'un qui veut se faire passer pour une autre personne
    const autre = "ab000000-0000-4000-8000-000000000099";
    const trafique = premier.contenu().map(({ name, value }) => ({
      name,
      value: name.startsWith("sb-") ? usurper(value, autre) : value,
    }));
    expect(trafique).not.toEqual(premier.contenu()); // garde-fou : le jeton a bien été modifié

    const { data, error } = await client(bocal(trafique).methodes).auth.getClaims();
    expect(error).not.toBeNull();
    expect(data?.claims.sub).not.toBe(autre);
  });

  it("un mauvais mot de passe ne donne aucun cookie de session", async (ctx) => {
    await exigerBase(ctx);
    const navigateur = bocal();
    const { error } = await client(navigateur.methodes).auth.signInWithPassword({
      email: COMPTE.email,
      password: "pas-le-bon-mot-de-passe",
    });
    expect(error).not.toBeNull();
    expect(navigateur.ecrits.filter((c) => c.value !== "")).toEqual([]);
  });
});
