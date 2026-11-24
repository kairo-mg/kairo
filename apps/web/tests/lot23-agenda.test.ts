import { beforeEach, describe, expect, it, vi } from "vitest";

// V06-15 · « Ajouter au calendrier » : le fichier .ics d'un programme, lu avec la session de la personne (la RLS des
// cultes décide) ; un identifiant inventé ou un programme qui ne la concerne pas donne une page introuvable.
const { getServerSupabase } = vi.hoisted(() => ({ getServerSupabase: vi.fn() }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));

import { GET } from "../app/api/agenda/[id]/route";

const ID = "a7200005-0000-4000-8000-000000000001";
const maybeSingle = vi.fn();
const requete = {
  select: vi.fn(() => requete),
  eq: vi.fn(() => requete),
  is: vi.fn(() => requete),
  maybeSingle,
};
const from = vi.fn(() => requete);
const appeler = (id: string) =>
  GET(new Request(`http://vdh.localhost:3000/api/agenda/${id}`), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  getServerSupabase.mockResolvedValue({ from });
});

describe("le fichier .ics d'un programme (V06-15)", () => {
  it("rend le fichier du programme, jamais mis en cache", async () => {
    maybeSingle.mockResolvedValue({
      data: {
        id: ID,
        title: "Soirée de prière (fictif)",
        starts_at: "2026-11-29T00:00:00+00:00",
        ends_at: "2026-11-29T02:00:00+00:00",
        location: "Salle principale (fictive)",
      },
    });
    const reponse = await appeler(ID);
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("Content-Type")).toBe("text/calendar; charset=utf-8");
    expect(reponse.headers.get("Content-Disposition")).toContain("attachment");
    expect(reponse.headers.get("Cache-Control")).toBe("private, no-store");
    const corps = await reponse.text();
    expect(corps).toContain("SUMMARY:Soirée de prière (fictif)");
    expect(corps).toContain("DTSTART:20261129T000000Z");
    expect(corps).toContain(`UID:${ID}@kairo`);
    expect(from).toHaveBeenCalledWith("services");
    expect(requete.eq).toHaveBeenCalledWith("id", ID);
    expect(requete.is).toHaveBeenCalledWith("archived_at", null);
  });
  it("un programme que la RLS ne rend pas : introuvable", async () => {
    maybeSingle.mockResolvedValue({ data: null });
    expect((await appeler(ID)).status).toBe(404);
  });
  it("un identifiant inventé : introuvable, sans appeler la base", async () => {
    expect((await appeler("../../autre")).status).toBe(404);
    expect(from).not.toHaveBeenCalled();
  });
  it("sans base configurée : indisponible", async () => {
    getServerSupabase.mockResolvedValue(null);
    expect((await appeler(ID)).status).toBe(503);
  });
});
