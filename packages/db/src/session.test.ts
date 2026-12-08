import { describe, expect, it } from "vitest";
import { createSessionClient, sessionCookieOptions } from "./session";

// Le vrai parcours (connexion, cookies écrits, session relue) est testé contre la base locale :
// packages/core/src/session.integration.test.ts. Ici, les règles des cookies et la construction du client.

describe("sessionCookieOptions", () => {
  it("HttpOnly, SameSite=Lax, Path=/, et JAMAIS d'attribut Domain", () => {
    const options = sessionCookieOptions(true);
    expect(options).toEqual({ path: "/", sameSite: "lax", httpOnly: true, secure: true });
    expect(options).not.toHaveProperty("domain");
  });

  it("Secure seulement quand on le demande (faux en local, en HTTP)", () => {
    expect(sessionCookieOptions(false).secure).toBe(false);
    expect(sessionCookieOptions(true).secure).toBe(true);
  });
});

describe("createSessionClient", () => {
  const cookies = { getAll: () => [], setAll: () => {} };

  it("refuse un délai maximal invalide", () => {
    expect(() =>
      createSessionClient("http://127.0.0.1:54321", "cle-publique", cookies, {
        secure: false,
        timeoutMs: -1,
      }),
    ).toThrow();
  });

  it("sans cookie, il n'y a pas de session, sans appel réseau", async () => {
    let appels = 0;
    const client = createSessionClient("http://127.0.0.1:54321", "cle-publique", cookies, {
      secure: false,
      fetch: async () => {
        appels++;
        throw new Error("aucun appel réseau attendu");
      },
    });
    const { data } = await client.auth.getClaims();
    expect(data).toBeNull();
    expect(appels).toBe(0);
  });

  it("V02-16 : la signature du navigateur part avec chaque appel (pour « Mes appareils »)", async () => {
    const vues: (string | null)[] = [];
    const client = createSessionClient("http://127.0.0.1:54321", "cle-publique", cookies, {
      secure: false,
      userAgent: "Mozilla/5.0 (iPhone) Safari/604.1",
      fetch: async (_entree, init) => {
        // Ce paquet n'a pas les types du DOM : le peu dont on a besoin des en-têtes et de la réponse
        const entetes = init?.headers as unknown as { get(nom: string): string | null };
        vues.push(entetes.get("user-agent"));
        const Reponse = (
          globalThis as unknown as { Response: new (corps: string, init: object) => never }
        ).Response;
        return new Reponse("[]", { status: 200, headers: { "Content-Type": "application/json" } });
      },
    });
    await client.rpc("get_community_theme", { p_host: "vdh.localhost" });
    expect(vues).toEqual(["Mozilla/5.0 (iPhone) Safari/604.1"]);
  });

  it("un appel passe par le délai maximal : une base muette devient une erreur, pas une attente sans fin", async () => {
    const client = createSessionClient("http://127.0.0.1:54321", "cle-publique", cookies, {
      secure: false,
      timeoutMs: 500,
      fetch: (_entree, init) =>
        new Promise((_resoudre, rejeter) => {
          // Ce paquet n'a pas les types du DOM : le peu dont on a besoin du signal d'annulation
          const signal = init?.signal as
            | { reason?: unknown; addEventListener(type: "abort", ecouteur: () => void): void }
            | undefined;
          signal?.addEventListener("abort", () => rejeter(signal.reason));
        }),
    });
    const debut = Date.now();
    const { error } = await client.rpc("get_community_theme", { p_host: "vdh.localhost" });
    expect(error).not.toBeNull();
    expect(Date.now() - debut).toBeLessThan(3000);
  });
});
