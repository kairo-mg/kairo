import { beforeEach, describe, expect, it, vi } from "vitest";

// Décision 36 · Le QR imprimé côté administration : l'orchestration seulement. Les droits réels (accueil, pasteur, super
// admin, session active, église de la demande) sont vérifiés par printed_church_code.test.sql.
const { getActiveChurchAuthority, getCurrentCommunity, getServerSupabase, activerDemande } =
  vi.hoisted(() => ({
    getActiveChurchAuthority: vi.fn(),
    getCurrentCommunity: vi.fn(),
    getServerSupabase: vi.fn(),
    activerDemande: vi.fn(),
  }));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/registration-requests", () => ({ activerDemande }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "vdh.localhost:3000" }),
}));
import { deciderInscription } from "../app/admin/(espace)/inscriptions/actions";
import { regenererCodeImprime } from "../app/admin/(espace)/qr/code-imprime-actions";

const DEMANDE = "d0000000-0000-4000-8000-000000000001";
const rpc = vi.fn(),
  maybeSingle = vi.fn();
const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const PRET = { etat: "pret" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getActiveChurchAuthority.mockResolvedValue({ eglise: { id: "church", name: "Église fictive" } });
  getCurrentCommunity.mockResolvedValue({ id: "community", cell: "ca-central" });
  getServerSupabase.mockResolvedValue({
    rpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
  });
  maybeSingle.mockResolvedValue({ data: { church_id: "church" } });
  activerDemande.mockResolvedValue(true);
});

describe("régénérer le code imprimé", () => {
  it("le serveur tire un code de 22 caractères pour l'église ACTIVE", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await regenererCodeImprime()).toEqual({ etat: "fait" });
    const [fonction, params] = rpc.mock.calls[0]!;
    expect(fonction).toBe("rotate_church_public_code");
    expect(params.p_church).toBe("church");
    expect(params.p_code).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it("l'accueil (refusé par la base) : refus", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "x" } });
    expect(await regenererCodeImprime()).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});

describe("décider une demande d'inscription", () => {
  it("une saisie invalide : rien n'est envoyé", async () => {
    expect(await deciderInscription(PRET, form({ requestId: "x", decision: "valider" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("une demande d'une AUTRE église que l'église active : refus", async () => {
    maybeSingle.mockResolvedValue({ data: { church_id: "autre" } });
    expect(
      await deciderInscription(PRET, form({ requestId: DEMANDE, decision: "valider" })),
    ).toEqual({ etat: "erreur", erreur: "refus" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("validée avec un courriel : la base crée la fiche, puis le serveur relie le compte", async () => {
    rpc.mockResolvedValue({
      data: [{ membership_id: "m1", email: "demande@exemple.test", deja: false }],
      error: null,
    });
    expect(
      await deciderInscription(PRET, form({ requestId: DEMANDE, decision: "valider" })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("review_registration_request", {
      p_request: DEMANDE,
      p_approve: true,
    });
    expect(activerDemande).toHaveBeenCalledWith(
      "ca-central",
      "community",
      DEMANDE,
      "demande@exemple.test",
      "http://vdh.localhost:3000",
    );
  });

  it("validée sans courriel, ou courriel déjà connu : aucun compte", async () => {
    rpc.mockResolvedValue({
      data: [{ membership_id: "m1", email: null, deja: false }],
      error: null,
    });
    await deciderInscription(PRET, form({ requestId: DEMANDE, decision: "valider" }));
    rpc.mockResolvedValue({
      data: [{ membership_id: null, email: "connu@exemple.test", deja: true }],
      error: null,
    });
    await deciderInscription(PRET, form({ requestId: DEMANDE, decision: "valider" }));
    expect(activerDemande).not.toHaveBeenCalled();
  });

  it("refusée : aucun compte", async () => {
    rpc.mockResolvedValue({
      data: [{ membership_id: null, email: null, deja: false }],
      error: null,
    });
    expect(
      await deciderInscription(PRET, form({ requestId: DEMANDE, decision: "refuser" })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("review_registration_request", {
      p_request: DEMANDE,
      p_approve: false,
    });
    expect(activerDemande).not.toHaveBeenCalled();
  });

  it("déjà traitée par quelqu'un d'autre : « déjà »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "x" } });
    expect(
      await deciderInscription(PRET, form({ requestId: DEMANDE, decision: "valider" })),
    ).toEqual({ etat: "erreur", erreur: "deja" });
  });

  it("le compte n'a pas pu être relié : erreur technique annoncée à l'accueil", async () => {
    rpc.mockResolvedValue({
      data: [{ membership_id: "m1", email: "demande@exemple.test", deja: false }],
      error: null,
    });
    activerDemande.mockResolvedValue(false);
    expect(
      await deciderInscription(PRET, form({ requestId: DEMANDE, decision: "valider" })),
    ).toEqual({ etat: "erreur", erreur: "technique" });
  });
});
