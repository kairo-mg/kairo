import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot P5 · P5-01 · La santé de l'application : aucune donnée, une lecture minimale du plan de contrôle, jamais en cache
// ni indexée ; 503 si la base ne répond pas (le service de surveillance alerte alors).
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@kairo/core", () => ({ getControlPlane: () => ({ rpc }) }));

import { GET } from "../app/api/sante/route";

beforeEach(() => {
  rpc.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/sante", () => {
  it("la base répond : 200, { etat: ok }, rien d'autre", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const reponse = await GET();
    expect(reponse.status).toBe(200);
    expect(await reponse.json()).toEqual({ etat: "ok" });
  });

  it("une seule lecture, celle du proxy, pour un domaine qui n'existe pas (aucune donnée lue)", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await GET();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("get_community_theme", { p_host: "sante.invalid" });
  });

  it("jamais en cache, jamais indexée", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const reponse = await GET();
    expect(reponse.headers.get("cache-control")).toBe("no-store");
    expect(reponse.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("la base répond une erreur : 503, sans le détail", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST000", message: "secret de connexion" },
    });
    const reponse = await GET();
    expect(reponse.status).toBe(503);
    const texte = await reponse.text();
    expect(JSON.parse(texte)).toEqual({ etat: "indisponible" });
    expect(texte).not.toContain("secret");
  });

  it("la base ne répond pas (délai dépassé, panne) : 503, sans exception", async () => {
    rpc.mockRejectedValue(new Error("délai dépassé"));
    const reponse = await GET();
    expect(reponse.status).toBe(503);
    expect(await reponse.json()).toEqual({ etat: "indisponible" });
  });
});
