import { beforeEach, expect, it, vi } from "vitest";

// V03-06 · Remplacer Auth et l'envoi évite tout compte ou courriel réel pendant les tests unitaires.
// Ici on vérifie l'orchestration ; member_invitations.test.sql vérifie les droits réels.
const {
  getActiveChurchAuthority,
  getCurrentCommunity,
  getServerSupabase,
  sendEmail,
  activateMemberInvitation,
} = vi.hoisted(() => ({
  getActiveChurchAuthority: vi.fn(),
  getCurrentCommunity: vi.fn(),
  getServerSupabase: vi.fn(),
  sendEmail: vi.fn(),
  activateMemberInvitation: vi.fn(),
}));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/member-invitations", () => ({ activateMemberInvitation }));
vi.mock("../lib/email", () => ({ sendEmail, echapperHtml: (s: string) => s }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "vdh.localhost:3000" }),
}));
// Rendre les paramètres visibles permet d'inspecter le lien envoyé sans dépendre du libellé traduit.
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (_key: string, values?: Record<string, string>) =>
    JSON.stringify(values),
}));
import {
  inviteMember,
  reviewMemberInvitation,
} from "../app/admin/(espace)/fideles/invitation-actions";
const id = "ae000000-0000-4000-8000-000000000009";
const rpc = vi.fn(),
  maybeSingle = vi.fn();
const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
beforeEach(() => {
  vi.clearAllMocks();
  getActiveChurchAuthority.mockResolvedValue({ eglise: { id: "church", name: "Église fictive" } });
  getCurrentCommunity.mockResolvedValue({ id: "community", cell: "ca-central" });
  getServerSupabase.mockResolvedValue({
    rpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
  });
  rpc.mockResolvedValue({ data: id, error: null });
  maybeSingle.mockResolvedValue({ data: { church_id: "church" } });
  sendEmail.mockResolvedValue(undefined);
  activateMemberInvitation.mockResolvedValue(true);
});
it("refuse un courriel invalide avant tout envoi", async () => {
  expect(
    await inviteMember({ etat: "pret" }, form({ email: "faux", requiresApproval: "oui" })),
  ).toEqual({ etat: "erreur", erreur: "formulaire" });
  expect(rpc).not.toHaveBeenCalled();
  expect(sendEmail).not.toHaveBeenCalled();
});
it("envoie le jeton dont seule l'empreinte est enregistrée", async () => {
  expect(
    await inviteMember(
      { etat: "pret" },
      form({ email: "fictif@test.local", requiresApproval: "oui" }),
    ),
  ).toEqual({ etat: "fait" });
  const args = rpc.mock.calls[0]?.[1];
  expect(args).toMatchObject({
    p_church: "church",
    p_requires_approval: true,
    p_hash: expect.stringMatching(/^[0-9a-f]{64}$/),
  });
  expect(sendEmail).toHaveBeenCalledWith(
    expect.objectContaining({
      to: "fictif@test.local",
      text: expect.stringContaining("/invitation?jeton="),
    }),
  );
});
it("annule le lien si le courriel échoue", async () => {
  sendEmail.mockRejectedValue(new Error("réseau"));
  expect(
    await inviteMember(
      { etat: "pret" },
      form({ email: "fictif@test.local", requiresApproval: "non" }),
    ),
  ).toEqual({ etat: "erreur", erreur: "technique" });
  expect(rpc).toHaveBeenCalledWith("review_member_invitation", {
    p_invitation: id,
    p_approve: false,
  });
});
it("un refus SQL n'envoie aucun lien", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
  expect(
    await inviteMember(
      { etat: "pret" },
      form({ email: "fictif@test.local", requiresApproval: "non" }),
    ),
  ).toEqual({ etat: "erreur", erreur: "refus" });
  expect(sendEmail).not.toHaveBeenCalled();
});
it("valide avant d'activer le compte", async () => {
  expect(
    await reviewMemberInvitation({ etat: "pret" }, form({ invitationId: id, approve: "oui" })),
  ).toEqual({ etat: "fait" });
  expect(rpc).toHaveBeenCalledWith("review_member_invitation", {
    p_invitation: id,
    p_approve: true,
  });
  expect(activateMemberInvitation).toHaveBeenCalledWith("ca-central", "community", id);
});
it("refus ou mauvaise église : aucune création de compte", async () => {
  maybeSingle.mockResolvedValue({ data: { church_id: "autre" } });
  expect(
    await reviewMemberInvitation({ etat: "pret" }, form({ invitationId: id, approve: "oui" })),
  ).toEqual({ etat: "erreur", erreur: "refus" });
  expect(activateMemberInvitation).not.toHaveBeenCalled();
});
it("un formulaire de validation trafiqué est refusé", async () => {
  expect(
    await reviewMemberInvitation({ etat: "pret" }, form({ invitationId: "faux", approve: "oui" })),
  ).toEqual({ etat: "erreur", erreur: "formulaire" });
});
