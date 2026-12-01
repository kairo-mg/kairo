import { describe, expect, it, vi } from "vitest";

// Lot E5 · L'accueil de l'église visitée : lu par visited_church avec la session de la personne (la base exige son
// passage récent) ; un refus de la base ou une forme inattendue n'affiche rien.
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: vi.fn() }));

import type { SessionClient } from "@kairo/db";
import { egliseVisitee } from "../lib/fidele";

const COMMUNAUTE = "0a000000-0000-4000-8000-000000000001";
const client = (reponse: { data: unknown; error: unknown }) => {
  const rpc = vi.fn().mockResolvedValue(reponse);
  return { rpc, supabase: { rpc } as unknown as SessionClient };
};

describe("egliseVisitee (lot E5)", () => {
  it("lit l'église visitée par sa communauté et son slug", async () => {
    const eglise = {
      name: "Église fictive",
      city: "Montréal",
      timezone: "America/Toronto",
      services: [{ title: "Veillée", starts_at: "2026-12-04T23:00:00Z", location: null }],
    };
    const { rpc, supabase } = client({ data: eglise, error: null });
    await expect(egliseVisitee(supabase, COMMUNAUTE, "montreal")).resolves.toEqual(eglise);
    expect(rpc).toHaveBeenCalledWith("visited_church", {
      p_community: COMMUNAUTE,
      p_slug: "montreal",
    });
  });

  it("refus de la base : rien", async () => {
    const { supabase } = client({ data: null, error: { code: "42501" } });
    await expect(egliseVisitee(supabase, COMMUNAUTE, "montreal")).resolves.toBeNull();
  });

  it("forme inattendue : rien", async () => {
    const { supabase } = client({ data: { name: "" }, error: null });
    await expect(egliseVisitee(supabase, COMMUNAUTE, "montreal")).resolves.toBeNull();
  });
});
