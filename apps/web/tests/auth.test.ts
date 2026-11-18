import { beforeEach, describe, expect, it, vi } from "vitest";

// getSessionUser décide si une personne est connectée. Le client Supabase est remplacé : on vérifie que TOUTE
// réponse inattendue donne « non connecté », jamais « connecté par défaut ». Le vrai parcours (jeton vérifié) est
// testé contre la base locale (packages/core/src/session.integration.test.ts).
const { getServerSupabase } = vi.hoisted(() => ({ getServerSupabase: vi.fn() }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
// « cache » de React ne garde rien entre deux tests : on le remplace par la fonction elle-même
vi.mock("react", () => ({ cache: <T>(f: T) => f }));

import { getSessionUser } from "../lib/auth";

const CLAIMS = {
  sub: "ab000000-0000-4000-8000-000000000001",
  aal: "aal1",
  session_id: "5e000000-0000-4000-8000-000000000001",
  role: "authenticated",
  is_anonymous: false,
};

function client(getClaims: () => Promise<unknown>) {
  return { auth: { getClaims } };
}

beforeEach(() => {
  getServerSupabase.mockReset();
});

describe("getSessionUser", () => {
  it("une personne connectée : qui, et à quel niveau d'assurance", async () => {
    getServerSupabase.mockResolvedValue(
      client(async () => ({ data: { claims: CLAIMS }, error: null })),
    );
    expect(await getSessionUser()).toEqual({
      userId: CLAIMS.sub,
      aal: "aal1",
      sessionId: CLAIMS.session_id,
    });
  });

  it("aucune communauté (page neutre) : non connecté", async () => {
    getServerSupabase.mockResolvedValue(null);
    expect(await getSessionUser()).toBeNull();
  });

  it("pas de session : non connecté", async () => {
    getServerSupabase.mockResolvedValue(client(async () => ({ data: null, error: null })));
    expect(await getSessionUser()).toBeNull();
  });

  it("jeton refusé par Supabase Auth : non connecté", async () => {
    getServerSupabase.mockResolvedValue(
      client(async () => ({ data: null, error: new Error("invalid JWT") })),
    );
    expect(await getSessionUser()).toBeNull();
  });

  it("Auth en panne (exception) : non connecté, sans faire tomber la page", async () => {
    getServerSupabase.mockResolvedValue(
      client(async () => {
        throw new Error("délai dépassé");
      }),
    );
    expect(await getSessionUser()).toBeNull();
  });

  it("revendications inattendues (rôle de service) : non connecté", async () => {
    getServerSupabase.mockResolvedValue(
      client(async () => ({ data: { claims: { ...CLAIMS, role: "service_role" } }, error: null })),
    );
    expect(await getSessionUser()).toBeNull();
  });
});
