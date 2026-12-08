import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-07 · Déconnexion : seulement depuis la même adresse (Origin), session fermée, vraie redirection HTTP 303.
const { getServerSupabase } = vi.hoisted(() => ({ getServerSupabase: vi.fn() }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));

import { POST } from "../app/auth/deconnexion/route";

const auth = { signOut: vi.fn(async () => ({ error: null })) };
const requete = (entetes: Record<string, string>) =>
  POST(
    new NextRequest("http://vdh.localhost:3000/auth/deconnexion", {
      method: "POST",
      headers: { host: "vdh.localhost:3000", ...entetes },
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  getServerSupabase.mockResolvedValue({ auth });
});

describe("/auth/deconnexion", () => {
  it("depuis l'administration : retour à /admin/connexion (V02-08)", async () => {
    const corps = new FormData();
    corps.set("espace", "admin");
    const reponse = await POST(
      new NextRequest("http://vdh.localhost:3000/auth/deconnexion", {
        method: "POST",
        headers: { host: "vdh.localhost:3000", origin: "http://vdh.localhost:3000" },
        body: corps,
      }),
    );
    expect(reponse.headers.get("location")).toBe("/admin/connexion");
  });

  it("un espace inconnu ou une adresse dans le formulaire : retour à /connexion, jamais ailleurs", async () => {
    const corps = new FormData();
    corps.set("espace", "https://pirate.example");
    const reponse = await POST(
      new NextRequest("http://vdh.localhost:3000/auth/deconnexion", {
        method: "POST",
        headers: { host: "vdh.localhost:3000", origin: "http://vdh.localhost:3000" },
        body: corps,
      }),
    );
    expect(reponse.headers.get("location")).toBe("/connexion");
  });

  it("depuis la même adresse : session de cet appareil fermée, redirection 303 vers /connexion", async () => {
    const reponse = await requete({ origin: "http://vdh.localhost:3000" });
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get("location")).toBe("/connexion");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it.each([
    ["un autre site", { origin: "https://pirate.example" }],
    ["une autre communauté", { origin: "http://eglise-test.localhost:3000" }],
    ["sans en-tête Origin", {}],
  ])("depuis %s : refusé (403), la session reste ouverte", async (_cas, entetes) => {
    const reponse = await requete(entetes);
    expect(reponse.status).toBe(403);
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});
