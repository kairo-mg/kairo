import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 26 · « Moi » : enregistrer, modifier sa fiche, son anniversaire (actions : Zod avant la base, règle 4), télécharger
// ses données (route), supprimer son compte (route : CSRF, Zod, courriel à l'adresse lue AVANT, session fermée).
const { getServerSupabase, getCurrentCommunity, sendEmail, journaliser, journaliserErreur } =
  vi.hoisted(() => ({
    getServerSupabase: vi.fn(),
    getCurrentCommunity: vi.fn(),
    sendEmail: vi.fn(),
    journaliser: vi.fn(),
    journaliserErreur: vi.fn(),
  }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/email", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  sendEmail,
}));
vi.mock("../lib/journal", () => ({ journaliser, journaliserErreur }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string) => cle,
}));

import {
  changerAnniversaire,
  enregistrer,
  modifierFiche,
  retirerEnregistre,
} from "../app/(fidele)/moi/actions";
import { GET as telecharger } from "../app/(fidele)/moi/donnees/fichier/route";
import { POST as supprimer } from "../app/(fidele)/moi/supprimer/confirmer/route";

const EGLISE = "0c000000-0000-4000-8000-000000000003";
const COMMUNAUTE = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  defaultLocale: "fr",
};
const PRET = { etat: "pret" } as const;
const rpc = vi.fn();
const auth = {
  getUser: vi.fn(async () => ({ data: { user: { id: "u1" } } })),
  signOut: vi.fn(async () => ({ error: null })),
};
const lecture = { maybeSingle: vi.fn(async () => ({ data: { email: "partante@exemple.test" } })) };
const from = vi.fn(() => ({ select: () => ({ eq: () => ({ eq: () => lecture }) }) }));
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: null, error: null });
  getServerSupabase.mockResolvedValue({ rpc, auth, from });
  getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
});

describe("enregistrer (V06-25)", () => {
  it("un verset, un message, un programme vont à la base", async () => {
    expect(
      await enregistrer(PRET, form({ churchId: EGLISE, kind: "verse", verseDay: "60" })),
    ).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("save_item", {
      p_church: EGLISE,
      p_kind: "verse",
      p_verse_day: 60,
      p_message: undefined,
      p_service: undefined,
    });
    await enregistrer(PRET, form({ churchId: EGLISE, kind: "message", messageId: EGLISE }));
    expect(rpc).toHaveBeenLastCalledWith(
      "save_item",
      expect.objectContaining({ p_message: EGLISE }),
    );
  });
  it("un type inconnu ou un identifiant faux : refusé avant la base", async () => {
    for (const v of <Record<string, string>[]>[
      { churchId: EGLISE, kind: "note", messageId: EGLISE },
      { churchId: EGLISE, kind: "message", messageId: "x" },
      { churchId: EGLISE, kind: "verse", verseDay: "0" },
    ]) {
      expect(await enregistrer(PRET, form(v))).toEqual({ etat: "erreur", erreur: "formulaire" });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it("un message qui n'est pas pour la personne : la base refuse", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "refus" } });
    expect(
      await enregistrer(PRET, form({ churchId: EGLISE, kind: "message", messageId: EGLISE })),
    ).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
  it("retirer : un identifiant valide seulement", async () => {
    expect(await retirerEnregistre(PRET, form({ id: EGLISE }))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("unsave_item", { p_id: EGLISE });
    expect(await retirerEnregistre(PRET, form({ id: "x" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
  });
});

describe("la fiche et l'anniversaire", () => {
  const fiche = {
    firstName: "Grâce",
    lastName: "Koffi",
    sex: "",
    birthDate: "1990-03-14",
    phone: "",
  };
  it("les champs vides ne sont pas envoyés (la base les met à vide)", async () => {
    expect(await modifierFiche(PRET, form(fiche))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("update_my_profile", {
      p_community: COMMUNAUTE.id,
      p_first_name: "Grâce",
      p_last_name: "Koffi",
      p_sex: undefined,
      p_birth_date: "1990-03-14",
      p_phone: undefined,
    });
  });
  it("un téléphone ou un prénom invalides : refusés avant la base", async () => {
    expect(await modifierFiche(PRET, form({ ...fiche, phone: "abc" }))).toMatchObject({
      etat: "erreur",
    });
    expect(await modifierFiche(PRET, form({ ...fiche, firstName: " " }))).toMatchObject({
      etat: "erreur",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("anniversaire : mes responsables ou personne", async () => {
    expect(await changerAnniversaire(PRET, form({ visibility: "nobody" }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("set_my_birthday_visibility", {
      p_community: COMMUNAUTE.id,
      p_visibility: "nobody",
    });
    expect(await changerAnniversaire(PRET, form({ visibility: "tous" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
  });
});

describe("télécharger mes données (V06-26)", () => {
  it("un fichier JSON jamais gardé en cache", async () => {
    rpc.mockResolvedValueOnce({ data: { person: { email: "moi@exemple.test" } }, error: null });
    const r = await telecharger();
    expect(r.headers.get("content-disposition")).toBe(
      'attachment; filename="mes-donnees-vdh.json"',
    );
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(JSON.parse(await r.text()).person.email).toBe("moi@exemple.test");
    expect(rpc).toHaveBeenCalledWith("my_data_export", { p_community: COMMUNAUTE.id });
  });
  it("sans fiche : introuvable ; jamais le contenu dans le journal", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    expect((await telecharger()).status).toBe(404);
    expect(JSON.stringify(journaliser.mock.calls)).not.toContain("@");
  });
});

describe("supprimer mon compte (V06-26)", () => {
  const demande = (valeurs: Record<string, string>, origin = "http://vdh.localhost:3000") =>
    supprimer(
      new NextRequest("http://vdh.localhost:3000/moi/supprimer/confirmer", {
        method: "POST",
        headers: { host: "vdh.localhost:3000", origin },
        body: form(valeurs),
      }),
    );
  it("une autre origine : refusée (CSRF), rien n'est appelé", async () => {
    const r = await demande(
      { comprends: "on", confirmation: "Partante Test" },
      "https://pirate.exemple",
    );
    expect(r.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("sans la case cochée : retour au formulaire, rien n'est supprimé", async () => {
    const r = await demande({ confirmation: "Partante Test" });
    expect(r.headers.get("location")).toBe("/moi/supprimer?erreur=nom");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse (nom, rôle, enfants) : le bon message", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23514", message: "nom" } });
    expect(
      (await demande({ comprends: "on", confirmation: "Autre" })).headers.get("location"),
    ).toBe("/moi/supprimer?erreur=nom");
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23503", message: "encore un rôle" } });
    expect(
      (await demande({ comprends: "on", confirmation: "Partante Test" })).headers.get("location"),
    ).toBe("/moi/supprimer?erreur=role");
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "23503", message: "foyer avec des enfants" },
    });
    expect(
      (await demande({ comprends: "on", confirmation: "Partante Test" })).headers.get("location"),
    ).toBe("/moi/supprimer?erreur=enfants");
    expect(sendEmail).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("supprimé : courriel à l'adresse lue avant, session fermée, appareil effacé, retour à la connexion", async () => {
    const r = await demande({ comprends: "on", confirmation: "Partante Test" });
    expect(rpc).toHaveBeenCalledWith("delete_my_account", {
      p_community: COMMUNAUTE.id,
      p_confirmation: "Partante Test",
    });
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "partante@exemple.test" }),
    );
    expect(auth.signOut).toHaveBeenCalled();
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("/connexion?compte=supprime");
    expect(r.headers.get("clear-site-data")).toBe('"cache", "storage"');
    expect(
      JSON.stringify([...journaliser.mock.calls, ...journaliserErreur.mock.calls]),
    ).not.toContain("partante@");
  });
});
