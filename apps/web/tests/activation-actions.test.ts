import { hashInvitationToken, hashRecoveryCode } from "@kairo/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-10 · Activation : jeton revérifié à chaque étape, compte créé avec le courriel DE L'INVITATION, rôle donné
// seulement APRÈS la double authentification, codes de secours hachés, rien de secret dans le journal.
const { getServerSupabase, getCurrentCommunity, createAdminClient } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getCurrentCommunity: vi.fn(),
  createAdminClient: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient }));

import { actionActivation, type EtatActivation } from "../app/admin/invitation/actions";

const JETON = "a".repeat(43);
const COMMUNAUTE = {
  id: "0a000000-0000-4000-8000-000000000001",
  name: "Vases d'honneur",
  cell: "ca-central",
};
const INVITATION = {
  id: "1e000000-0000-4000-8000-000000000001",
  email: "nouvelle@test.local",
  community_id: COMMUNAUTE.id,
};

const session = {
  rpc: vi.fn(),
  auth: {
    signInWithPassword: vi.fn(),
    mfa: { listFactors: vi.fn(), unenroll: vi.fn(), enroll: vi.fn(), challengeAndVerify: vi.fn() },
  },
};
const admin = {
  rpc: vi.fn(),
  auth: { admin: { createUser: vi.fn(), updateUserById: vi.fn() } },
};

function motDePasse(password: string, confirmation = password, jeton = JETON) {
  const f = new FormData();
  f.set("etape", "motDePasse");
  f.set("jeton", jeton);
  f.set("password", password);
  f.set("confirmation", confirmation);
  return f;
}
function code(valeur: string) {
  const f = new FormData();
  f.set("etape", "totp");
  f.set("jeton", JETON);
  f.set("code", valeur);
  return f;
}
const TOTP: EtatActivation = {
  etape: "totp",
  factorId: "fa000000-0000-4000-8000-000000000001",
  qrCode: "data:image/svg+xml;x",
  secret: "SECRET",
};
const BON = "un cantique au matin";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue(session);
  getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
  createAdminClient.mockReturnValue(admin);
  session.rpc.mockImplementation(async (fonction: string) =>
    fonction === "invitation_by_token"
      ? { data: [INVITATION], error: null }
      : { data: COMMUNAUTE.id, error: null },
  );
  session.auth.signInWithPassword.mockResolvedValue({ error: null });
  session.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [], all: [] }, error: null });
  session.auth.mfa.enroll.mockResolvedValue({
    data: {
      id: "fa000000-0000-4000-8000-000000000001",
      totp: { qr_code: "data:image/svg+xml;x", secret: "SECRET" },
    },
    error: null,
  });
  session.auth.mfa.challengeAndVerify.mockResolvedValue({ error: null });
  admin.rpc.mockResolvedValue({ data: null, error: null });
  admin.auth.admin.createUser.mockResolvedValue({ error: null });
  admin.auth.admin.updateUserById.mockResolvedValue({ error: null });
});

describe("étape 1 : le mot de passe", () => {
  it("nouveau compte : créé avec le courriel DE L'INVITATION, connecté, double authentification préparée", async () => {
    expect(await actionActivation({ etape: "motDePasse" }, motDePasse(BON))).toEqual(TOTP);
    expect(session.rpc).toHaveBeenCalledWith("invitation_by_token", {
      p_token_hash: await hashInvitationToken(JETON),
    });
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith({
      email: "nouvelle@test.local",
      password: BON,
      email_confirm: true,
      app_metadata: { mot_de_passe_provisoire: false },
    });
    expect(session.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "nouvelle@test.local",
      password: BON,
    });
    expect(session.auth.mfa.enroll).toHaveBeenCalledWith({
      factorType: "totp",
      issuer: "Vases d'honneur",
      friendlyName: "Kaïro",
    });
    // Le rôle n'est PAS donné à cette étape
    expect(session.rpc).not.toHaveBeenCalledWith("accept_invitation", expect.anything());
  });

  it("compte existant (une fidèle qui devient responsable) : reçoit le mot de passe, pas de second compte", async () => {
    admin.rpc.mockResolvedValue({ data: "ab000000-0000-4000-8000-000000000009", error: null });
    await actionActivation({ etape: "motDePasse" }, motDePasse(BON));
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith(
      "ab000000-0000-4000-8000-000000000009",
      { password: BON, email_confirm: true, app_metadata: { mot_de_passe_provisoire: false } },
    );
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("double authentification déjà vérifiée : elle est demandée, pas réinscrite", async () => {
    session.auth.mfa.listFactors.mockResolvedValue({
      data: { totp: [{ id: "fa000000-0000-4000-8000-000000000009" }], all: [] },
      error: null,
    });
    expect(await actionActivation({ etape: "motDePasse" }, motDePasse(BON))).toEqual({
      etape: "totp",
      factorId: "fa000000-0000-4000-8000-000000000009",
      qrCode: null,
      secret: null,
    });
    expect(session.auth.mfa.enroll).not.toHaveBeenCalled();
  });

  it("une inscription inachevée (facteur non vérifié) est retirée avant d'en préparer une nouvelle", async () => {
    session.auth.mfa.listFactors.mockResolvedValue({
      data: {
        totp: [],
        all: [
          { id: "fa000000-0000-4000-8000-00000000000a", factor_type: "totp", status: "unverified" },
        ],
      },
      error: null,
    });
    await actionActivation({ etape: "motDePasse" }, motDePasse(BON));
    expect(session.auth.mfa.unenroll).toHaveBeenCalledWith({
      factorId: "fa000000-0000-4000-8000-00000000000a",
    });
  });

  it.each([
    ["trop court", "court", "court", "motDePasse"],
    ["deux saisies différentes", BON, "un cantique au soir", "confirmation"],
    ["qui contient le courriel", "nouvelle2026!xyz", "nouvelle2026!xyz", "motDePasse"],
  ])(
    "mot de passe %s : refusé, AUCUN compte créé",
    async (_cas, password, confirmation, erreur) => {
      expect(
        await actionActivation({ etape: "motDePasse" }, motDePasse(password, confirmation)),
      ).toEqual({ etape: "motDePasse", erreur });
      expect(createAdminClient).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["un jeton mal formé", "pas-un-jeton", [INVITATION]],
    ["une invitation introuvable (utilisée, expirée, annulée)", JETON, []],
    [
      "l'invitation d'une AUTRE communauté",
      JETON,
      [{ ...INVITATION, community_id: "0a000000-0000-4000-8000-000000000002" }],
    ],
  ])("%s : « invitation », la clé secrète n'est jamais utilisée", async (_cas, jeton, lignes) => {
    session.rpc.mockResolvedValue({ data: lignes, error: null });
    expect(await actionActivation({ etape: "motDePasse" }, motDePasse(BON, BON, jeton))).toEqual({
      etape: "motDePasse",
      erreur: "invitation",
    });
    expect(createAdminClient).not.toHaveBeenCalled();
  });
});

describe("étape 2 : le code, puis le rôle, puis les codes de secours", () => {
  it("code juste : aal2, ALORS accept_invitation, puis dix codes de secours dont seules les empreintes partent", async () => {
    const etat = await actionActivation(TOTP, code("123 456"));
    expect(session.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: TOTP.etape === "totp" ? TOTP.factorId : "",
      code: "123456",
    });
    const ordre = session.rpc.mock.calls.map(([fonction]) => fonction);
    expect(ordre).toEqual(["invitation_by_token", "accept_invitation", "store_recovery_codes"]);
    expect(session.rpc).toHaveBeenCalledWith("accept_invitation", {
      p_token_hash: await hashInvitationToken(JETON),
    });

    expect(etat.etape).toBe("codes");
    const codes = etat.etape === "codes" ? etat.codes : [];
    expect(codes).toHaveLength(10);
    const envoyees = session.rpc.mock.calls.find(
      ([fonction]) => fonction === "store_recovery_codes",
    )![1].p_code_hashes;
    expect(envoyees).toEqual(await Promise.all(codes.map(hashRecoveryCode)));
    expect(JSON.stringify(envoyees)).not.toContain(codes[0]);
  });

  it("code faux : refusé, le rôle n'est PAS donné", async () => {
    session.auth.mfa.challengeAndVerify.mockResolvedValue({
      error: { code: "mfa_verification_failed" },
    });
    expect(await actionActivation(TOTP, code("000000"))).toEqual({ ...TOTP, erreur: "code" });
    expect(session.rpc).not.toHaveBeenCalledWith("accept_invitation", expect.anything());
  });

  it("la base refuse l'invitation (expirée entre-temps) : pas de codes de secours", async () => {
    session.rpc.mockImplementation(async (fonction: string) =>
      fonction === "invitation_by_token"
        ? { data: [INVITATION], error: null }
        : { data: null, error: { code: "P0002" } },
    );
    expect(await actionActivation(TOTP, code("123456"))).toEqual({ ...TOTP, erreur: "invitation" });
    expect(session.rpc).not.toHaveBeenCalledWith("store_recovery_codes", expect.anything());
  });

  it("un code mal formé ne va pas jusqu'à Supabase", async () => {
    expect(await actionActivation(TOTP, code("12a456"))).toEqual({ ...TOTP, erreur: "code" });
    expect(session.auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });

  it("l'étape du code sans être passé par le mot de passe ne fait rien", async () => {
    expect(await actionActivation({ etape: "motDePasse" }, code("123456"))).toEqual({
      etape: "motDePasse",
    });
    expect(session.auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });
});

it("le journal ne contient ni mot de passe, ni courriel, ni jeton", async () => {
  admin.auth.admin.createUser.mockResolvedValue({ error: { code: "unexpected_failure" } });
  await actionActivation({ etape: "motDePasse" }, motDePasse("mot de passe secret !"));
  const journal = JSON.stringify(vi.mocked(console.warn).mock.calls);
  expect(journal).toContain("unexpected_failure");
  for (const secret of ["mot de passe secret", "nouvelle@test.local", JETON])
    expect(journal).not.toContain(secret);
});

// Une ligne du journal, relue (JSON)
function lignes(): Record<string, unknown>[] {
  return vi.mocked(console.warn).mock.calls.map(([texte]) => JSON.parse(String(texte)));
}

describe("reprise et journal (activation qui échoue en préproduction)", () => {
  it("exception : le journal dit l'ÉTAPE et le message nettoyé, sans courriel, mot de passe ni jeton", async () => {
    createAdminClient.mockImplementation(() => {
      throw new Error("Configuration invalide : SUPABASE_SECRET_KEY est manquante");
    });
    expect(await actionActivation({ etape: "motDePasse" }, motDePasse(BON))).toEqual({
      etape: "motDePasse",
      erreur: "technique",
    });
    expect(lignes()).toContainEqual({
      evenement: "activation.exception",
      code: "Error",
      etape: "cle_secrete",
      message: "Configuration invalide : SUPABASE_SECRET_KEY est manquante",
    });
  });

  it("le message d'une erreur de Supabase est écrit, mais le courriel et le jeton y sont masqués", async () => {
    admin.auth.admin.createUser.mockResolvedValue({
      error: Object.assign(new Error(`nouvelle@test.local rejected, token ${JETON}`), {
        code: "unexpected_failure",
        status: 500,
      }),
    });
    await actionActivation({ etape: "motDePasse" }, motDePasse(BON));
    const ligne = lignes().find((l) => l.evenement === "activation.compte_refuse");
    expect(ligne).toMatchObject({
      code: "unexpected_failure",
      status: 500,
      etape: "creation_compte",
    });
    const journal = JSON.stringify(lignes());
    for (const secret of ["nouvelle@test.local", JETON, BON]) expect(journal).not.toContain(secret);
  });

  it("le compte a été créé par un essai précédent : il est REPRIS (mot de passe redonné), pas recréé", async () => {
    admin.rpc.mockResolvedValue({ data: "ab000000-0000-4000-8000-00000000000b", error: null });
    expect(await actionActivation({ etape: "motDePasse" }, motDePasse(BON))).toEqual(TOTP);
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith(
      "ab000000-0000-4000-8000-00000000000b",
      { password: BON, email_confirm: true, app_metadata: { mot_de_passe_provisoire: false } },
    );
  });

  it("le compte apparaît entre la recherche et la création (email_exists) : on le retrouve et on le reprend", async () => {
    admin.rpc
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: "ab000000-0000-4000-8000-00000000000c", error: null });
    admin.auth.admin.createUser.mockResolvedValue({ error: { code: "email_exists", status: 422 } });
    expect(await actionActivation({ etape: "motDePasse" }, motDePasse(BON))).toEqual(TOTP);
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith(
      "ab000000-0000-4000-8000-00000000000c",
      { password: BON, email_confirm: true, app_metadata: { mot_de_passe_provisoire: false } },
    );
  });

  it("la recherche du compte échoue : on s'arrête (pas de création à l'aveugle), étape journalisée", async () => {
    admin.rpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "permission denied" },
    });
    expect(await actionActivation({ etape: "motDePasse" }, motDePasse(BON))).toEqual({
      etape: "motDePasse",
      erreur: "technique",
    });
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(lignes()).toContainEqual({
      evenement: "activation.recherche_refusee",
      code: "42501",
      etape: "recherche_compte",
      message: "permission denied",
    });
  });

  it("la liste des facteurs échoue : erreur technique journalisée, pas d'inscription à l'aveugle", async () => {
    session.auth.mfa.listFactors.mockResolvedValue({
      data: null,
      error: { code: "x", status: 500 },
    });
    expect(await actionActivation({ etape: "motDePasse" }, motDePasse(BON))).toEqual({
      etape: "motDePasse",
      erreur: "technique",
    });
    expect(session.auth.mfa.enroll).not.toHaveBeenCalled();
  });
});
