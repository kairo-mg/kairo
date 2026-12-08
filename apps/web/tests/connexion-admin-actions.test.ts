import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-08, V02-11, V02-17 · Connexion de l'administration : mot de passe, puis double authentification (code, code de
// secours, configuration obligatoire) ; blocage par compte ; alertes plafonnées. Supabase est remplacé ; le vrai
// parcours est dans e2e/admin/.
const {
  getServerSupabase,
  getCurrentCommunity,
  findAdminChurchIds,
  etapeDeLaDoubleAuthentification,
} = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getCurrentCommunity: vi.fn(),
  findAdminChurchIds: vi.fn(),
  etapeDeLaDoubleAuthentification: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/auth", () => ({ findAdminChurchIds, etapeDeLaDoubleAuthentification }));
const blocage = vi.hoisted(() => ({
  estBloque: vi.fn(),
  noterEchec: vi.fn(),
  effacerEchecs: vi.fn(),
  destinatairesDeLAlerte: vi.fn(),
  alertePermise: vi.fn(),
}));
vi.mock("../lib/securite/blocage", () => blocage);
// Lot E3 · Le verrou d'inactivité : levé après un code juste, posé par « verrouillerAdministration »
const verrou = vi.hoisted(() => ({ leverVerrou: vi.fn(), poserVerrou: vi.fn() }));
vi.mock("../lib/admin/verrou", () => verrou);
const secours = vi.hoisted(() => ({ consommerCodeDeSecours: vi.fn(), supprimerLesTotp: vi.fn() }));
vi.mock("../lib/securite/double-authentification", () => secours);
const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("../lib/email", async (original) => ({ ...(await original<object>()), sendEmail }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string, valeurs?: Record<string, string>) =>
    valeurs ? `${cle} ${JSON.stringify(valeurs)}` : cle,
}));

import {
  actionConnexionAdmin,
  verrouillerAdministration,
  type EtatConnexionAdmin,
} from "../app/admin/connexion/actions";

const COMMUNAUTE = {
  id: "0a000000-0000-4000-8000-000000000001",
  name: "Vases d'honneur",
  cell: "ca-central",
};
const PERSONNE = { id: "ab000000-0000-4000-8000-000000000005", email: "tresorier@test.local" };
const supabase = {
  rpc: vi.fn(),
  auth: {
    signInWithPassword: vi.fn(),
    signOut: vi.fn(async () => ({ error: null })),
    getUser: vi.fn(),
    mfa: { listFactors: vi.fn(), unenroll: vi.fn(), enroll: vi.fn(), challengeAndVerify: vi.fn() },
  },
};
const INITIAL: EtatConnexionAdmin = { etape: "formulaire" };

function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) f.set(nom, valeur);
  return f;
}
const motDePasse = (email: string, password: string) =>
  formulaire({ intention: "motDePasse", email, password });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue(supabase);
  getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
  findAdminChurchIds.mockResolvedValue(["0c000000-0000-4000-8000-000000000001"]);
  etapeDeLaDoubleAuthentification.mockResolvedValue("totp");
  supabase.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
  supabase.auth.getUser.mockResolvedValue({ data: { user: PERSONNE }, error: null });
  supabase.auth.mfa.listFactors.mockResolvedValue({
    data: { totp: [{ id: "fa000000-0000-4000-8000-000000000005" }], all: [] },
  });
  supabase.auth.mfa.challengeAndVerify.mockResolvedValue({ error: null });
  supabase.auth.mfa.enroll.mockResolvedValue({
    data: {
      id: "fa000000-0000-4000-8000-0000000000aa",
      totp: { qr_code: "data:image/svg+xml;x", secret: "NOUVELLE" },
    },
    error: null,
  });
  supabase.rpc.mockResolvedValue({ data: null, error: null });
  blocage.estBloque.mockResolvedValue(false);
  blocage.noterEchec.mockResolvedValue(false);
  blocage.effacerEchecs.mockResolvedValue(undefined);
  blocage.destinatairesDeLAlerte.mockResolvedValue([
    { email: "superadmin@test.local", prenom: "Superadmin" },
  ]);
  blocage.alertePermise.mockResolvedValue(true);
  secours.consommerCodeDeSecours.mockResolvedValue(true);
  secours.supprimerLesTotp.mockResolvedValue(undefined);
  sendEmail.mockResolvedValue(undefined);
});

describe("étape 1 : mot de passe", () => {
  it("mot de passe juste : PAS encore connecté, l'étape du code suit (aal2 exigé)", async () => {
    expect(
      await actionConnexionAdmin(INITIAL, motDePasse(" Tresorier@Test.Local ", "le bon")),
    ).toEqual({ etape: "totp" });
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "tresorier@test.local",
      password: "le bon",
    });
    expect(blocage.effacerEchecs).toHaveBeenCalledWith(
      "ca-central",
      "tresorier@test.local",
      "password",
    );
  });

  it("compte sans TOTP : la configuration est obligatoire", async () => {
    etapeDeLaDoubleAuthentification.mockResolvedValue("inscrire");
    expect(
      await actionConnexionAdmin(INITIAL, motDePasse("tresorier@test.local", "le bon")),
    ).toEqual({ etape: "inscrire" });
  });

  it.each([
    ["compte inconnu", { code: "invalid_credentials", status: 400 }],
    ["mauvais mot de passe", { code: "invalid_credentials", status: 400 }],
  ])("%s : le MÊME message, l'échec est noté", async (_cas, erreur) => {
    supabase.auth.signInWithPassword.mockResolvedValue({ data: {}, error: erreur });
    expect(await actionConnexionAdmin(INITIAL, motDePasse("x@test.local", "y"))).toEqual({
      etape: "formulaire",
      erreur: "identifiants",
    });
    expect(blocage.noterEchec).toHaveBeenCalledWith("ca-central", "x@test.local", "password");
  });

  it("aucun rôle d'administration ici : session fermée, « accès »", async () => {
    findAdminChurchIds.mockResolvedValue([]);
    expect(await actionConnexionAdmin(INITIAL, motDePasse("fidele@test.local", "le bon"))).toEqual({
      etape: "formulaire",
      erreur: "acces",
    });
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("compte bloqué : refus AVANT Supabase", async () => {
    blocage.estBloque.mockResolvedValue(true);
    expect(
      await actionConnexionAdmin(INITIAL, motDePasse("tresorier@test.local", "le bon")),
    ).toEqual({ etape: "formulaire", erreur: "bloque" });
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("contrôle des essais impossible : pas de connexion (fermé par défaut)", async () => {
    blocage.estBloque.mockRejectedValue(new Error("clé absente"));
    expect(
      await actionConnexionAdmin(INITIAL, motDePasse("tresorier@test.local", "le bon")),
    ).toEqual({ etape: "formulaire", erreur: "technique" });
  });

  it("la limite de Supabase (429) n'est pas comptée", async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: "over_request_rate_limit", status: 429 },
    });
    await actionConnexionAdmin(INITIAL, motDePasse("x@test.local", "y"));
    expect(blocage.noterEchec).not.toHaveBeenCalled();
  });
});

describe("étape 2 : le code de l'application", () => {
  const code = (valeur: string) => formulaire({ intention: "code", code: valeur });

  it("code juste : connecté (aal2), le facteur vient de la SESSION", async () => {
    expect(await actionConnexionAdmin({ etape: "totp" }, code("123 456"))).toEqual({
      etape: "connecte",
    });
    expect(supabase.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({
      factorId: "fa000000-0000-4000-8000-000000000005",
      code: "123456",
    });
    expect(blocage.effacerEchecs).toHaveBeenCalledWith(
      "ca-central",
      "tresorier@test.local",
      "totp",
    );
    // Lot E3 · Le code juste lève le verrou d'inactivité de l'administration
    expect(verrou.leverVerrou).toHaveBeenCalledOnce();
  });

  it("Lot E3 · verrouillerAdministration pose le verrou ; un code faux ne le lève pas", async () => {
    await verrouillerAdministration();
    expect(verrou.poserVerrou).toHaveBeenCalledOnce();
    supabase.auth.mfa.challengeAndVerify.mockResolvedValue({
      error: { code: "mfa_verification_failed" },
    });
    await actionConnexionAdmin({ etape: "totp" }, code("000000"));
    expect(verrou.leverVerrou).not.toHaveBeenCalled();
  });

  it("code faux : refusé et compté (sorte « totp »), le verrou reste", async () => {
    supabase.auth.mfa.challengeAndVerify.mockResolvedValue({
      error: { code: "mfa_verification_failed" },
    });
    expect(await actionConnexionAdmin({ etape: "totp" }, code("000000"))).toEqual({
      etape: "totp",
      erreur: "code",
    });
    expect(blocage.noterEchec).toHaveBeenCalledWith("ca-central", "tresorier@test.local", "totp");
  });

  it("le 5e code faux bloque et prévient le super admin", async () => {
    supabase.auth.mfa.challengeAndVerify.mockResolvedValue({
      error: { code: "mfa_verification_failed" },
    });
    blocage.noterEchec.mockResolvedValue(true);
    expect(await actionConnexionAdmin({ etape: "totp" }, code("000000"))).toEqual({
      etape: "totp",
      erreur: "bloque",
    });
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("sans session (ou plus de rôle) : retour au mot de passe, rien n'est vérifié", async () => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: { code: "no_session" },
    });
    expect(await actionConnexionAdmin({ etape: "totp" }, code("123456"))).toEqual({
      etape: "formulaire",
    });
    expect(supabase.auth.mfa.challengeAndVerify).not.toHaveBeenCalled();
  });
});

describe("téléphone perdu : code de secours", () => {
  const codeDeSecours = (valeur: string) => formulaire({ intention: "secours", code: valeur });

  it("code valable : consommé, l'ancien TOTP supprimé, le super admin prévenu, un NOUVEAU TOTP à configurer", async () => {
    supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [], all: [] } });
    const etat = await actionConnexionAdmin({ etape: "secours" }, codeDeSecours("ABCDE-FGHJK"));
    expect(secours.consommerCodeDeSecours).toHaveBeenCalledWith(
      "ca-central",
      PERSONNE.id,
      "ABCDE-FGHJK",
    );
    expect(secours.supprimerLesTotp).toHaveBeenCalledWith("ca-central", PERSONNE.id);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]![0].subject).toContain("secours.sujet");
    expect(etat).toEqual({
      etape: "inscription",
      factorId: "fa000000-0000-4000-8000-0000000000aa",
      qrCode: "data:image/svg+xml;x",
      secret: "NOUVELLE",
    });
  });

  it("code faux ou déjà utilisé : refusé, compté, aucun TOTP supprimé", async () => {
    secours.consommerCodeDeSecours.mockResolvedValue(false);
    expect(await actionConnexionAdmin({ etape: "secours" }, codeDeSecours("ABCDE-FGHJK"))).toEqual({
      etape: "secours",
      erreur: "secours",
    });
    expect(blocage.noterEchec).toHaveBeenCalledWith("ca-central", "tresorier@test.local", "totp");
    expect(secours.supprimerLesTotp).not.toHaveBeenCalled();
  });

  it("compte bloqué : le code de secours n'est même pas essayé", async () => {
    blocage.estBloque.mockResolvedValue(true);
    expect(await actionConnexionAdmin({ etape: "secours" }, codeDeSecours("ABCDE-FGHJK"))).toEqual({
      etape: "secours",
      erreur: "bloque",
    });
    expect(secours.consommerCodeDeSecours).not.toHaveBeenCalled();
  });
});

describe("configuration obligatoire d'un TOTP", () => {
  const INSCRIPTION: EtatConnexionAdmin = {
    etape: "inscription",
    factorId: "fa000000-0000-4000-8000-0000000000aa",
    qrCode: "q",
    secret: "s",
  };

  it("code juste : aal2, et une nouvelle série de 10 codes de secours (empreintes seulement)", async () => {
    const etat = await actionConnexionAdmin(
      INSCRIPTION,
      formulaire({ intention: "codeInscription", code: "123456" }),
    );
    expect(etat.etape).toBe("codes");
    const [fonction, parametres] = supabase.rpc.mock.calls[0]!;
    expect(fonction).toBe("store_recovery_codes");
    expect(parametres.p_code_hashes).toHaveLength(10);
    for (const empreinte of parametres.p_code_hashes) expect(empreinte).toMatch(/^[0-9a-f]{64}$/);
  });

  it("un TOTP vérifié existe déjà : on demande son code, pas une nouvelle configuration", async () => {
    expect(
      await actionConnexionAdmin({ etape: "inscrire" }, formulaire({ intention: "preparer" })),
    ).toEqual({ etape: "totp" });
    expect(supabase.auth.mfa.enroll).not.toHaveBeenCalled();
  });
});

describe("plafond des alertes (une par compte et par heure)", () => {
  it("un blocage dans l'heure qui suit une alerte : pas de nouveau courriel", async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: { code: "invalid_credentials", status: 400 },
    });
    blocage.noterEchec.mockResolvedValue(true);
    blocage.alertePermise.mockResolvedValue(false);
    expect(await actionConnexionAdmin(INITIAL, motDePasse("tresorier@test.local", "faux"))).toEqual(
      { etape: "formulaire", erreur: "bloque" },
    );
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

it("le journal ne contient ni courriel, ni mot de passe, ni code", async () => {
  supabase.auth.signInWithPassword.mockResolvedValue({
    data: {},
    error: { code: "invalid_credentials", status: 400 },
  });
  await actionConnexionAdmin(INITIAL, motDePasse("secret@test.local", "MotDePasseSecret"));
  supabase.auth.mfa.challengeAndVerify.mockResolvedValue({
    error: { code: "mfa_verification_failed" },
  });
  await actionConnexionAdmin({ etape: "totp" }, formulaire({ intention: "code", code: "987654" }));
  const journal = JSON.stringify(vi.mocked(console.warn).mock.calls);
  for (const secret of ["secret@test.local", "MotDePasseSecret", "987654"])
    expect(journal).not.toContain(secret);
});
