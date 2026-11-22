import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ access: vi.fn(), db: vi.fn() }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin: mocks.access }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.db }));
import {
  readPastoralNotes,
  createPastoralNote,
} from "../app/admin/(espace)/fideles/pastoral-note-actions";
const id = "ae000000-0000-4000-8000-000000000009",
  rpc = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  mocks.access.mockResolvedValue({ ok: true });
  mocks.db.mockResolvedValue({ rpc });
});
describe("actions des notes", () => {
  it("refuse les entrées avant tout appel à la base", async () => {
    expect(await readPastoralNotes("invalide")).toEqual({ ok: false });
    expect(await createPastoralNote({ membershipId: id, body: " " })).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("refuse une session absente", async () => {
    mocks.access.mockResolvedValue({ ok: false });
    expect(await readPastoralNotes(id)).toEqual({ ok: false });
    expect(await createPastoralNote({ membershipId: id, body: "Note fictive" })).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("ne transforme pas un refus SQL en lecture vide réussie", async () => {
    rpc.mockResolvedValue({ error: { code: "42501" }, data: null });
    expect(await readPastoralNotes(id)).toEqual({ ok: false });
  });
  it("renvoie les seules notes validées", async () => {
    rpc.mockResolvedValue({ error: null, data: [] });
    expect(await readPastoralNotes(id)).toEqual({ ok: true, notes: [] });
    rpc.mockResolvedValue({ error: null, data: [{ email: "interdit" }] });
    expect(await readPastoralNotes(id)).toEqual({ ok: false });
  });
  it("crée sans permettre de choisir l’auteur", async () => {
    rpc.mockResolvedValue({ error: null, data: id });
    expect(await createPastoralNote({ membershipId: id, body: " Note fictive " })).toBe(true);
    expect(rpc).toHaveBeenCalledWith("create_pastoral_note", {
      p_membership: id,
      p_body: "Note fictive",
    });
  });
  it("conserve les erreurs confidentielles hors des journaux", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockRejectedValue(new Error("Contenu fictif confidentiel"));
    expect(await readPastoralNotes(id)).toEqual({ ok: false });
    expect(await createPastoralNote({ membershipId: id, body: "Note fictive" })).toBe(false);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
