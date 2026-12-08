import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 22 · Le direct (V06-11) et la lecture d'un message (V06-09) : entrées revalidées par Zod (règle 4) avant tout
// appel, la base décide (droits, module), l'erreur de la base devient un message d'écran.
const { getServerSupabase, verifierAccesAdmin, lancerFilePush } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  verifierAccesAdmin: vi.fn(),
  lancerFilePush: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin }));
vi.mock("../lib/push/lancer", () => ({ lancerFilePush }));

import {
  arreterDirect,
  enregistrerPlateforme,
  lancerDirect,
  retirerPlateforme,
} from "../app/admin/(espace)/direct/actions";
import { marquerMessageLu } from "../app/(fidele)/messages/actions";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const FACEBOOK = "a2200000-0000-4000-8000-000000000001";
const YOUTUBE = "a2200000-0000-4000-8000-000000000002";
const PRET = { etat: "pret" } as const;
const rpc = vi.fn();
const form = (valeurs: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs))
    for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  verifierAccesAdmin.mockResolvedValue({ ok: true, eglise: { id: EGLISE } });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("les plateformes du direct (V06-11)", () => {
  it("ajoute une plateforme : nom et lien nettoyés, sans identifiant", async () => {
    const etat = await enregistrerPlateforme(
      PRET,
      form({ nom: "  YouTube ", lien: " https://www.youtube.com/@eglise-fictive ", position: "1" }),
    );
    expect(etat).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("save_live_platform", {
      p_church: EGLISE,
      p_name: "YouTube",
      p_url: "https://www.youtube.com/@eglise-fictive",
      p_position: 1,
      p_id: undefined,
    });
  });
  it("modifie une plateforme existante (son identifiant)", async () => {
    await enregistrerPlateforme(
      PRET,
      form({ id: FACEBOOK, nom: "Facebook", lien: "https://facebook.com/eglise-fictive" }),
    );
    expect(rpc).toHaveBeenCalledWith(
      "save_live_platform",
      expect.objectContaining({ p_id: FACEBOOK, p_position: 0 }),
    );
  });
  it.each([
    ["un lien http", "http://facebook.com/eglise"],
    ["un lien javascript:", "javascript:alert(1)"],
    ["un lien sans domaine", "https://localhost"],
    ["un lien avec une espace", "https://facebook.com/une eglise"],
  ])("%s : refusé sans appeler la base", async (_cas, lien) => {
    expect(await enregistrerPlateforme(PRET, form({ nom: "Facebook", lien }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("un nom vide ou trop long : refusé", async () => {
    for (const nom of ["   ", "x".repeat(41)])
      expect(
        await enregistrerPlateforme(PRET, form({ nom, lien: "https://facebook.com/eglise" })),
      ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("le même nom qu'une autre plateforme : « déjà »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "doublon" } });
    expect(
      await enregistrerPlateforme(PRET, form({ nom: "Facebook", lien: "https://facebook.com/e" })),
    ).toEqual({ etat: "erreur", erreur: "deja" });
  });
  it("retirer : un identifiant valide seulement ; la base refuse à qui n'a pas le droit", async () => {
    expect(await retirerPlateforme(PRET, form({ id: "pas-un-uuid" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    expect(await retirerPlateforme(PRET, form({ id: FACEBOOK }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    expect(rpc).toHaveBeenCalledWith("archive_live_platform", { p_id: FACEBOOK });
  });
});

describe("« On est en direct » (V06-11, V06-12)", () => {
  it("lance le direct sur les plateformes cochées, sans doublon", async () => {
    expect(await lancerDirect(PRET, form({ plateformes: [FACEBOOK, YOUTUBE, FACEBOOK] }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("start_live", {
      p_church: EGLISE,
      p_platforms: [FACEBOOK, YOUTUBE],
    });
    // V06-18 · Les notifications du direct partent sur les téléphones, après la réponse
    expect(lancerFilePush).toHaveBeenCalledTimes(1);
  });
  it("aucune plateforme cochée ou un identifiant inventé : refusé sans appeler la base", async () => {
    expect(await lancerDirect(PRET, form({}))).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(await lancerDirect(PRET, form({ plateformes: ["facebook"] }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(lancerFilePush).not.toHaveBeenCalled();
  });
  it("hors de l'administration (pas d'accès) : refusé sans appeler la base", async () => {
    verifierAccesAdmin.mockResolvedValue({ ok: false, raison: "aal1" });
    expect(await lancerDirect(PRET, form({ plateformes: [FACEBOOK] }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    expect(await arreterDirect()).toEqual({ etat: "erreur", erreur: "refus" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse (accueil, module inactif) : « refus »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    expect(await lancerDirect(PRET, form({ plateformes: [FACEBOOK] }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
  it("arrête le direct de l'église active", async () => {
    expect(await arreterDirect()).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("end_live", { p_church: EGLISE });
  });
});

describe("ouvrir un message (V06-09)", () => {
  it("marque le message comme lu", async () => {
    expect(await marquerMessageLu(FACEBOOK)).toBe(true);
    expect(rpc).toHaveBeenCalledWith("mark_message_read", { p_message: FACEBOOK });
  });
  it("un identifiant inventé : rien n'est appelé", async () => {
    expect(await marquerMessageLu("../autre")).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("un message qui n'est pas le sien : la base refuse, rien ne casse", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    expect(await marquerMessageLu(FACEBOOK)).toBe(false);
  });
});
