import { beforeEach, expect, it, vi } from "vitest";

// Le client privilégié est remplacé : on doit notamment prouver qu'Auth n'est pas appelé avant l'accord SQL.
const { createAdminClient } = vi.hoisted(() => ({ createAdminClient: vi.fn() }));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient }));
import { activateMemberInvitation, readMemberInvitation } from "../lib/member-invitations";
const rpc = vi.fn(),
  createUser = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  createAdminClient.mockReturnValue({ rpc, auth: { admin: { createUser } } });
});
it("un jeton mal formé n'accède pas à la base", async () => {
  expect(await readMemberInvitation("ca-central", "community", "faux")).toBeNull();
  expect(rpc).not.toHaveBeenCalled();
});
it("aucun compte Auth n'est créé sans approbation SQL", async () => {
  rpc.mockResolvedValue({ data: [], error: null });
  expect(await activateMemberInvitation("ca-central", "community", "invitation")).toBe(false);
  expect(createUser).not.toHaveBeenCalled();
});
it("crée puis rattache le compte au courriel validé dans la base", async () => {
  rpc.mockImplementation(async (name: string) => ({
    data: name === "member_invitation_activation" ? [{ email: "fictif@test.local" }] : null,
    error: null,
  }));
  createUser.mockResolvedValue({ data: { user: { id: "user" } }, error: null });
  expect(await activateMemberInvitation("ca-central", "community", "invitation")).toBe(true);
  // Correctif du 24 déc. : le mot de passe aléatoire de Supabase Auth n'est pas « choisi »
  expect(createUser).toHaveBeenCalledWith({
    email: "fictif@test.local",
    email_confirm: true,
    app_metadata: { mot_de_passe_provisoire: true },
  });
  expect(rpc).toHaveBeenCalledWith("attach_invited_user", {
    p_community: "community",
    p_invitation: "invitation",
    p_user: "user",
  });
});
it("réutilise un compte existant sans en créer un second", async () => {
  rpc.mockImplementation(async (name: string) => ({
    data:
      name === "member_invitation_activation"
        ? [{ email: "fictif@test.local" }]
        : name === "auth_user_id_by_email"
          ? "existing"
          : null,
    error: null,
  }));
  expect(await activateMemberInvitation("ca-central", "community", "invitation")).toBe(true);
  expect(createUser).not.toHaveBeenCalled();
});
