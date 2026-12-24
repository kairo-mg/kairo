import { beforeEach, expect, it, vi } from "vitest";

// Décision 36 · La demande du QR imprimé validée par l'accueil : le compte créé pour cette adresse. Correctif du 24 déc. :
// Supabase Auth lui pose un mot de passe aléatoire ; la marque dit qu'il n'est pas « choisi » (my_password_state), pour
// que Réglages ne demande pas un « mot de passe actuel » que la personne n'a jamais eu.
const { createAdminClient } = vi.hoisted(() => ({ createAdminClient: vi.fn() }));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient }));
import { activerDemande } from "../lib/registration-requests";

const rpc = vi.fn(),
  createUser = vi.fn(),
  signInWithOtp = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  createAdminClient.mockReturnValue({ rpc, auth: { admin: { createUser }, signInWithOtp } });
  signInWithOtp.mockResolvedValue({ error: null });
});

it("nouvelle adresse : compte créé avec la marque « mot de passe provisoire », rattaché, code envoyé", async () => {
  rpc.mockResolvedValue({ data: null, error: null });
  createUser.mockResolvedValue({ data: { user: { id: "compte" } }, error: null });
  expect(
    await activerDemande(
      "ca-central",
      "communaute",
      "demande",
      "fictif@test.local",
      "https://x.test",
    ),
  ).toBe(true);
  expect(createUser).toHaveBeenCalledWith({
    email: "fictif@test.local",
    email_confirm: true,
    app_metadata: { mot_de_passe_provisoire: true },
  });
  expect(rpc).toHaveBeenCalledWith("attach_requested_user", {
    p_community: "communaute",
    p_request: "demande",
    p_user: "compte",
  });
  expect(signInWithOtp).toHaveBeenCalled();
});

it("adresse déjà liée à un compte : aucun compte créé, sa marque n'est pas touchée", async () => {
  rpc.mockImplementation(async (nom: string) => ({
    data: nom === "auth_user_id_by_email" ? "existant" : null,
    error: null,
  }));
  expect(
    await activerDemande("ca-central", "communaute", "demande", "fictif@test.local", null),
  ).toBe(true);
  expect(createUser).not.toHaveBeenCalled();
});
