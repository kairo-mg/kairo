import { beforeEach, describe, expect, it, vi } from "vitest";

// Informations à jour pour tous les fidèles · GET /api/fidele/version : l'empreinte de fidele_version, lue avec la
// session de la personne, rien d'autre, jamais en cache.
const { rpc, communaute, client, utilisateur } = vi.hoisted(() => ({
  rpc: vi.fn(),
  utilisateur: vi.fn(),
  communaute: vi.fn(),
  client: vi.fn(),
}));
vi.mock("../lib/community", () => ({ getCurrentCommunity: communaute }));
vi.mock("../lib/auth", () => ({ getSessionUser: utilisateur }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: client }));

import { GET } from "../app/api/fidele/version/route";

const COMMUNAUTE = "0a000000-0000-4000-8000-000000000001";

beforeEach(() => {
  rpc.mockReset();
  communaute.mockReset().mockResolvedValue({ id: COMMUNAUTE });
  client.mockReset().mockResolvedValue({ rpc });
  utilisateur.mockReset().mockResolvedValue({ id: "ab000000-0000-4000-8000-000000000001" });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/fidele/version", () => {
  it("autorisé : l'empreinte de la personne connectée, pour la communauté du domaine", async () => {
    rpc.mockResolvedValue({ data: "abc123", error: null });
    const reponse = await GET();
    expect(reponse.status).toBe(200);
    expect(await reponse.json()).toEqual({ version: "abc123" });
    expect(rpc).toHaveBeenCalledWith("fidele_version", { p_community: COMMUNAUTE });
  });

  it("jamais en cache, jamais indexée", async () => {
    rpc.mockResolvedValue({ data: "abc123", error: null });
    const reponse = await GET();
    expect(reponse.headers.get("cache-control")).toBe("private, no-store");
    expect(reponse.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("refusé : sans fiche ou session inactive (null), 401 sans corps", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const reponse = await GET();
    expect(reponse.status).toBe(401);
    expect(await reponse.text()).toBe("");
  });

  it("refusé : pas connecté, 401 sans appeler la base", async () => {
    utilisateur.mockResolvedValue(null);
    const reponse = await GET();
    expect(reponse.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("adresse inconnue : 404, sans appeler la base", async () => {
    communaute.mockResolvedValue(null);
    const reponse = await GET();
    expect(reponse.status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("la fonction n'existe pas encore (migration pas passée) : 404, sans journal", async () => {
    const erreur = vi.spyOn(console, "error");
    const avertissement = vi.spyOn(console, "warn");
    rpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function" },
    });
    const reponse = await GET();
    expect(reponse.status).toBe(404);
    expect(erreur).not.toHaveBeenCalled();
    expect(avertissement).not.toHaveBeenCalled();
  });

  it("la base répond une erreur : 503, sans le détail", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "57014", message: "détail interne" } });
    const reponse = await GET();
    expect(reponse.status).toBe(503);
    expect(await reponse.text()).toBe("");
  });
});
