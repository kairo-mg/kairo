import { beforeEach, describe, expect, it, vi } from "vitest";

// V08-02 · « Donner mon avis » : saisie validée (Zod) AVANT la base, l'église vient de la session (jamais du
// formulaire), le tri réservé au super admin, et la limite quotidienne (54000) traduite.
const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  db: vi.fn(),
  person: vi.fn(),
  eglise: vi.fn(),
  communaute: vi.fn(),
}));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin: mocks.access }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.db }));
vi.mock("../lib/auth", () => ({ getCurrentPerson: mocks.person }));
vi.mock("../lib/fidele", () => ({ egliseDuFidele: mocks.eglise }));
vi.mock("../lib/community", () => ({ getCurrentCommunity: mocks.communaute }));
import { envoyerAvisAdmin, trierAvis } from "../app/admin/(espace)/avis/actions";
import { envoyerAvisFidele } from "../app/(fidele)/moi/avis/actions";

const PRET = { etat: "pret" } as const;
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const RETOUR = "fb000000-0000-4000-8000-000000000001";
const rpc = vi.fn();
function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  return f;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mocks.db.mockResolvedValue({ rpc });
  mocks.access.mockResolvedValue({ ok: true, eglise: { id: EGLISE, isSuperAdmin: true } });
  mocks.person.mockResolvedValue({ id: "ad000000-0000-4000-8000-000000000009" });
  mocks.eglise.mockResolvedValue(EGLISE);
  mocks.communaute.mockResolvedValue({ id: "0a000000-0000-4000-8000-000000000001" });
  rpc.mockResolvedValue({ data: RETOUR, error: null });
});

describe("envoyer un avis", () => {
  it("fidèle : à SON église, avec l'écran d'origine", async () => {
    expect(
      await envoyerAvisFidele(PRET, formulaire({ page: "/agenda", message: " Retour fictif " })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("submit_feedback", {
      p_church: EGLISE,
      p_page: "/agenda",
      p_message: "Retour fictif",
    });
  });
  it("refuse un message vide ou une adresse externe, sans appeler la base", async () => {
    expect(await envoyerAvisFidele(PRET, formulaire({ page: "/", message: "  " }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(
      await envoyerAvisAdmin(PRET, formulaire({ page: "https://ailleurs.test", message: "x" })),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("sans session : refus", async () => {
    mocks.person.mockResolvedValue(null);
    expect(await envoyerAvisFidele(PRET, formulaire({ page: "/", message: "x" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    mocks.access.mockResolvedValue({ ok: false });
    expect(await envoyerAvisAdmin(PRET, formulaire({ page: "/", message: "x" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("responsable : à l'église ACTIVE ; trop de retours (54000) : « deja »", async () => {
    expect(await envoyerAvisAdmin(PRET, formulaire({ page: "/admin", message: "x" }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("submit_feedback", {
      p_church: EGLISE,
      p_page: "/admin",
      p_message: "x",
    });
    rpc.mockResolvedValue({ data: null, error: { code: "54000" } });
    expect(await envoyerAvisAdmin(PRET, formulaire({ page: "/admin", message: "x" }))).toEqual({
      etat: "erreur",
      erreur: "deja",
    });
  });
});

describe("trier un avis", () => {
  it("super admin : niveau et « fait »", async () => {
    expect(
      await trierAvis(PRET, formulaire({ feedbackId: RETOUR, severity: "blocking", done: "oui" })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("triage_feedback", {
      p_feedback: RETOUR,
      p_severity: "blocking",
      p_done: true,
    });
  });
  it("refuse un niveau inconnu, et qui n'est pas super admin", async () => {
    expect(await trierAvis(PRET, formulaire({ feedbackId: RETOUR, severity: "urgent" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    mocks.access.mockResolvedValue({ ok: true, eglise: { id: EGLISE, isSuperAdmin: false } });
    expect(await trierAvis(PRET, formulaire({ feedbackId: RETOUR, severity: "later" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("un refus de la base (42501) reste un refus", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await trierAvis(PRET, formulaire({ feedbackId: RETOUR, severity: "later" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});
