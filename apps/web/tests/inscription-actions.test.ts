import { CONSENT_VERSION } from "@kairo/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V03-02, V03-03, V03-04 · L'inscription : cookie d'entrée exigé, tout revalidé, consentement versionné, un courriel
// déjà connu ne révèle jamais son existence (rien n'est écrit, même réponse), aucun renseignement dans le journal.
const { getServerSupabase, getCurrentCommunity, createAdminClient, lireEntree, cookies, headers } =
  vi.hoisted(() => ({
    getServerSupabase: vi.fn(),
    getCurrentCommunity: vi.fn(),
    createAdminClient: vi.fn(),
    lireEntree: vi.fn(),
    cookies: vi.fn(),
    headers: vi.fn(),
  }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient }));
vi.mock("../lib/qr", () => ({
  COOKIE_ENTREE: "kairo-entree",
  ENTREE_UTILISEE: "utilisee",
  ENTREE_UTILISEE_SECONDES: 600,
  lireEntree,
  readRegistrationEntry: lireEntree,
  COOKIE_INSCRIPTION: "kairo-inscription",
  getQrSecret: () => "un-secret-fictif-au-moins-trente-deux-caracteres",
}));
vi.mock("next/headers", () => ({ cookies, headers }));
// Décision 36 · Le code du QR imprimé (cookie de la page /q/<code>), revérifié dans la base
const { lirePagePublique } = vi.hoisted(() => ({ lirePagePublique: vi.fn() }));
vi.mock("../lib/printed-code", () => ({ COOKIE_DEMANDE: "kairo-demande", lirePagePublique }));

const invitationHelpers = vi.hoisted(() => ({
  readMemberInvitation: vi.fn(),
  activateMemberInvitation: vi.fn(),
}));
vi.mock("../lib/member-invitations", () => ({
  ...invitationHelpers,
  MEMBER_INVITATION_COOKIE: "kairo-invitation-fidele",
}));

import { beginRegistration, inscrire, type EtatInscription } from "../app/inscription/actions";

const COMMUNAUTE = {
  id: "0a000000-0000-4000-8000-000000000001",
  name: "Vases d'honneur",
  cell: "ca-central",
};
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const NOUVEAU = "ab0000ff-0000-4000-8000-000000000001";
const SAISIE: EtatInscription = { etat: "saisie" };

const session = {
  auth: { signInWithOtp: vi.fn(), verifyOtp: vi.fn(), signInWithPassword: vi.fn() },
};
const admin = {
  rpc: vi.fn(),
  auth: { admin: { createUser: vi.fn(), deleteUser: vi.fn() } },
};
const jar = { get: vi.fn(), set: vi.fn(), delete: vi.fn() };

function formulaire(modif: Record<string, string> = {}) {
  const f = new FormData();
  const valeurs = {
    prenom: "Grâce",
    nom: "Koffi",
    sexe: "female",
    contact: "Grace.K@Exemple.Test",
    naissance: "1990-04-12",
    connu: "friend",
    autreEglise: "none",
    consentement: "oui",
    version: CONSENT_VERSION,
    ...modif,
  };
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
}
// Les réponses de la base, par fonction
function base(reponses: Partial<Record<string, { data: unknown; error: unknown }>> = {}) {
  admin.rpc.mockImplementation(
    async (fonction: string) =>
      reponses[fonction] ??
      {
        church_id_by_slug: { data: EGLISE, error: null },
        auth_user_id_by_email: { data: null, error: null },
        register_newcomer: { data: "a0000000-0000-4000-8000-0000000000ff", error: null },
        // Décision 35 : le numéro normalisé selon le pays de l'église, et aucun compte ne le porte encore
        phone_account_for_church: { data: [{ phone: "14505550142", user_id: null }], error: null },
        // Décision 36 : aucune fiche validée sans compte n'attend ce numéro
        claim_phone_person: { data: null, error: null },
        submit_registration_request: { data: "d0000000-0000-4000-8000-000000000001", error: null },
      }[fonction],
  );
}
const appels = (fonction: string) => admin.rpc.mock.calls.filter(([f]) => f === fonction);

let journal: { mock: { calls: unknown[][] } };
beforeEach(() => {
  vi.clearAllMocks();
  lirePagePublique.mockResolvedValue(null);
  journal = vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue(session);
  getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
  createAdminClient.mockReturnValue(admin);
  cookies.mockResolvedValue(jar);
  headers.mockResolvedValue(new Headers({ host: "vdh.localhost:3000" }));
  jar.get.mockImplementation((name: string) =>
    name === "kairo-entree" ? { value: "cookie-signe" } : undefined,
  );
  lireEntree.mockResolvedValue({ community: COMMUNAUTE.id, slug: "saint-hyacinthe" });
  session.auth.signInWithOtp.mockResolvedValue({ error: null });
  admin.auth.admin.createUser.mockResolvedValue({ data: { user: { id: NOUVEAU } }, error: null });
  admin.auth.admin.deleteUser.mockResolvedValue({ error: null });
  // Lot E2 · Par défaut, la connexion directe échoue : on revient au code par courriel
  session.auth.signInWithPassword.mockResolvedValue({ error: { code: "indisponible" } });
  session.auth.verifyOtp.mockResolvedValue({ error: null });
  base();
});

describe("une nouvelle personne, avec un courriel", () => {
  it("compte créé, fiche avec la version du consentement ; connexion directe impossible : code envoyé, cookie effacé", async () => {
    expect(await inscrire(SAISIE, formulaire())).toEqual({
      etat: "courriel",
      email: "grace.k@exemple.test",
    });
    // Décision 35 : un mot de passe PROVISOIRE (jamais montré), marqué comme tel
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith({
      email: "grace.k@exemple.test",
      email_confirm: true,
      password: expect.stringMatching(/^.{48,}$/),
      app_metadata: { adresse_a_confirmer: true, mot_de_passe_provisoire: true },
    });
    expect(appels("church_id_by_slug")[0]?.[1]).toEqual({
      p_community: COMMUNAUTE.id,
      p_slug: "saint-hyacinthe",
    });
    expect(appels("register_newcomer")[0]?.[1]).toMatchObject({
      p_church: EGLISE,
      p_user: NOUVEAU,
      p_email: "grace.k@exemple.test",
      p_phone: null,
      p_status: "newcomer",
      p_consent_version: CONSENT_VERSION,
      p_heard_from: "friend",
    });
    expect(session.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "grace.k@exemple.test",
      options: {
        shouldCreateUser: false,
        emailRedirectTo: "http://vdh.localhost:3000/auth/confirmer",
      },
    });
    expect(jar.set).toHaveBeenCalledWith(
      "kairo-entree",
      "utilisee",
      expect.objectContaining({ httpOnly: true, maxAge: 600 }),
    );
  });

  // Lot E2 · La connexion directe : SEULEMENT pour le compte qu'on vient de créer. Décision 35 : la session s'ouvre avec
  // le mot de passe provisoire posé à la création, puis le code de confirmation part aussitôt (comme Facebook).
  it("connexion directe : la session s'ouvre, le code de confirmation part, l'entrée est consommée", async () => {
    session.auth.signInWithPassword.mockResolvedValue({ error: null });
    expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "connecte" });
    const motDePasse = admin.auth.admin.createUser.mock.calls[0]?.[0].password;
    expect(session.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "grace.k@exemple.test",
      password: motDePasse,
    });
    expect(session.auth.signInWithOtp).toHaveBeenCalledOnce();
    expect(session.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "grace.k@exemple.test",
      options: {
        shouldCreateUser: false,
        emailRedirectTo: "http://vdh.localhost:3000/auth/confirmer",
      },
    });
    expect(jar.set).toHaveBeenCalledWith("kairo-entree", "utilisee", expect.anything());
  });

  it("connexion directe : un envoi du code refusé ne bloque pas l'arrivée dans l'espace", async () => {
    session.auth.signInWithPassword.mockResolvedValue({ error: null });
    session.auth.signInWithOtp.mockResolvedValue({ error: { code: "over_email_send_rate_limit" } });
    expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "connecte" });
  });

  it("connexion directe refusée par Supabase : on revient au code par courriel", async () => {
    expect(await inscrire(SAISIE, formulaire())).toEqual({
      etat: "courriel",
      email: "grace.k@exemple.test",
    });
    expect(session.auth.signInWithOtp).toHaveBeenCalled();
  });

  it("« de passage » : visiteur", async () => {
    await inscrire(SAISIE, formulaire({ autreEglise: "passing" }));
    expect(appels("register_newcomer")[0]?.[1]).toMatchObject({ p_status: "visitor" });
  });
});

describe("V03-03 : un courriel déjà connu ne révèle jamais son existence", () => {
  it("un compte existe : rien n'est écrit, MÊME réponse, code envoyé", async () => {
    base({ auth_user_id_by_email: { data: "ab000000-0000-4000-8000-000000000001", error: null } });
    const nouveau = await inscrire(SAISIE, formulaire());
    expect(nouveau).toEqual({ etat: "courriel", email: "grace.k@exemple.test" });
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(appels("register_newcomer")).toHaveLength(0);
    expect(session.auth.signInWithOtp).toHaveBeenCalledOnce();
  });

  // Lot E2 · Sécurité : ouvrir la session d'une adresse déjà connue serait prendre le compte de quelqu'un d'autre
  it("un compte existe : JAMAIS de connexion directe", async () => {
    session.auth.signInWithPassword.mockResolvedValue({ error: null });
    base({ auth_user_id_by_email: { data: "ab000000-0000-4000-8000-000000000001", error: null } });
    expect(await inscrire(SAISIE, formulaire())).toEqual({
      etat: "courriel",
      email: "grace.k@exemple.test",
    });
    expect(session.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(session.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("une fiche de cette communauté a ce courriel (sans compte) : JAMAIS de connexion directe", async () => {
    session.auth.signInWithPassword.mockResolvedValue({ error: null });
    base({ register_newcomer: { data: null, error: null } });
    expect((await inscrire(SAISIE, formulaire())).etat).toBe("courriel");
    expect(session.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("une fiche de cette communauté a ce courriel (sans compte) : le compte créé est retiré, même réponse", async () => {
    base({ register_newcomer: { data: null, error: null } });
    expect(await inscrire(SAISIE, formulaire())).toEqual({
      etat: "courriel",
      email: "grace.k@exemple.test",
    });
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith(NOUVEAU);
  });

  it("compte créé entre-temps (email_exists) : rien n'est écrit, même réponse", async () => {
    admin.auth.admin.createUser.mockResolvedValue({
      data: { user: null },
      error: { code: "email_exists" },
    });
    expect(await inscrire(SAISIE, formulaire())).toEqual({
      etat: "courriel",
      email: "grace.k@exemple.test",
    });
    expect(appels("register_newcomer")).toHaveLength(0);
  });

  it("l'envoi du code échoue (limite) : même réponse", async () => {
    session.auth.signInWithOtp.mockResolvedValue({
      error: { code: "over_email_send_rate_limit", status: 429 },
    });
    expect(await inscrire(SAISIE, formulaire())).toEqual({
      etat: "courriel",
      email: "grace.k@exemple.test",
    });
  });
});

describe("V03-05 : avec des enfants", () => {
  const enfant = {
    prenom: "Noah",
    naissance: new Date(Date.now() - 6 * 365.25 * 86400e3).toISOString().slice(0, 10),
  };
  it("les enfants partent avec le parent, dans le même appel", async () => {
    await inscrire(
      SAISIE,
      formulaire({ enfants: JSON.stringify([enfant]), consentementParental: "oui" }),
    );
    expect(appels("register_newcomer")[0]?.[1]).toMatchObject({
      p_children: [{ first_name: "Noah", birth_date: enfant.naissance }],
    });
  });
  it.each([
    ["sans le consentement du parent", { enfants: JSON.stringify([enfant]) }],
    ["une liste illisible", { enfants: "{pas du json", consentementParental: "oui" }],
    [
      "un jeune de 15 ans",
      {
        enfants: JSON.stringify([{ prenom: "Ado", naissance: "2000-01-01" }]),
        consentementParental: "oui",
      },
    ],
  ])("%s : refusé, rien n'est écrit", async (_cas, modif) => {
    expect(await inscrire(SAISIE, formulaire(modif))).toEqual({
      etat: "saisie",
      erreur: "formulaire",
    });
    expect(createAdminClient).not.toHaveBeenCalled();
  });
});

describe("téléphone seulement (décision 35)", () => {
  it("un compte À SON NUMÉRO (adresse interne), la fiche, puis la session : la personne est dans son espace", async () => {
    session.auth.signInWithPassword.mockResolvedValue({ error: null });
    expect(await inscrire(SAISIE, formulaire({ contact: "450 555-0142" }))).toEqual({
      etat: "connecte",
    });
    expect(appels("phone_account_for_church")[0]?.[1]).toEqual({
      p_church: EGLISE,
      p_phone: "450 555-0142",
    });
    const cree = admin.auth.admin.createUser.mock.calls[0]?.[0];
    expect(cree).toMatchObject({
      email_confirm: true,
      phone: "14505550142",
      phone_confirm: true,
      app_metadata: { mot_de_passe_provisoire: true },
    });
    expect(cree.email).toMatch(/@sans-courriel\.invalid$/);
    expect(appels("register_newcomer")[0]?.[1]).toMatchObject({
      p_user: NOUVEAU,
      p_email: null,
      p_phone: "450 555-0142",
    });
    expect(session.auth.signInWithPassword).toHaveBeenCalledWith({
      email: cree.email,
      password: cree.password,
    });
    // Aucun code : il n'y a pas de courriel, et pas de SMS
    expect(session.auth.signInWithOtp).not.toHaveBeenCalled();
    expect(jar.set).toHaveBeenCalledWith("kairo-entree", "utilisee", expect.anything());
  });

  it("un numéro déjà lié à un compte : rien n'est écrit, « ce numéro a déjà une fiche »", async () => {
    base({
      phone_account_for_church: {
        data: [{ phone: "14505550142", user_id: "ab000000-0000-4000-8000-000000000001" }],
        error: null,
      },
    });
    expect(await inscrire(SAISIE, formulaire({ contact: "450 555-0142" }))).toEqual({
      etat: "telephoneConnu",
    });
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(appels("register_newcomer")).toHaveLength(0);
    expect(session.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("compte au même numéro créé entre-temps (phone_exists) : « ce numéro a déjà une fiche »", async () => {
    admin.auth.admin.createUser.mockResolvedValue({
      data: { user: null },
      error: { code: "phone_exists" },
    });
    expect(await inscrire(SAISIE, formulaire({ contact: "450 555-0142" }))).toEqual({
      etat: "telephoneConnu",
    });
    expect(appels("register_newcomer")).toHaveLength(0);
  });

  it("un numéro que la base ne sait pas normaliser : la fiche sans compte (décision 29)", async () => {
    base({ phone_account_for_church: { data: [{ phone: null, user_id: null }], error: null } });
    expect(await inscrire(SAISIE, formulaire({ contact: "450 555-0142" }))).toEqual({
      etat: "sansCourriel",
    });
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(appels("register_newcomer")[0]?.[1]).toMatchObject({ p_user: null, p_email: null });
  });

  it("la fiche est refusée par la base : le compte créé est retiré", async () => {
    base({ register_newcomer: { data: null, error: { code: "23514", message: "x" } } });
    expect(await inscrire(SAISIE, formulaire({ contact: "450 555-0142" }))).toEqual({
      etat: "saisie",
      erreur: "technique",
    });
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith(NOUVEAU);
  });
});

describe("refus : rien n'est écrit", () => {
  it.each([
    ["sans consentement", { consentement: "" }, "formulaire"],
    ["une ancienne version du consentement", { version: "v0" }, "formulaire"],
    [
      "un enfant de moins de 14 ans",
      { naissance: new Date(Date.now() - 10 * 365.25 * 86400e3).toISOString().slice(0, 10) },
      "mineur",
    ],
    ["un statut inventé", { autreEglise: "member" }, "formulaire"],
  ])("%s", async (_cas, modif, erreur) => {
    expect(await inscrire(SAISIE, formulaire(modif))).toEqual({ etat: "saisie", erreur });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("sans cookie d'entrée valable (pas de scan, expiré, autre communauté)", async () => {
    lireEntree.mockResolvedValue(null);
    expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "saisie", erreur: "entree" });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("l'église du cookie n'existe plus", async () => {
    base({ church_id_by_slug: { data: null, error: null } });
    expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "saisie", erreur: "entree" });
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("la fiche est refusée par la base : le compte vide est retiré, erreur technique", async () => {
    base({ register_newcomer: { data: null, error: { code: "23514", message: "x" } } });
    expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "saisie", erreur: "technique" });
    expect(admin.auth.admin.deleteUser).toHaveBeenCalledWith(NOUVEAU);
    expect(jar.set).not.toHaveBeenCalled();
  });
});

describe("décision 36 : le QR imprimé", () => {
  const PAGE = {
    code: "CodeImprimeFictif12345",
    churchId: EGLISE,
    slug: "saint-hyacinthe",
    name: "Église fictive",
    city: null,
    timezone: "America/Toronto",
    agenda: true,
  };

  it("sans scan mais avec le code imprimé : une DEMANDE, ni compte, ni fiche, ni code", async () => {
    lireEntree.mockResolvedValue(null);
    lirePagePublique.mockResolvedValue(PAGE);
    base();
    expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "demande", avecCourriel: true });
    expect(appels("submit_registration_request")[0]?.[1]).toMatchObject({
      p_community: COMMUNAUTE.id,
      p_code: PAGE.code,
      p_first_name: "Grâce",
      p_email: "grace.k@exemple.test",
      p_phone: null,
      p_consent_version: CONSENT_VERSION,
    });
    expect(appels("register_newcomer")).toHaveLength(0);
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
    expect(session.auth.signInWithOtp).not.toHaveBeenCalled();
    expect(session.auth.signInWithPassword).not.toHaveBeenCalled();
    // Une demande par passage : le cookie du code part
    expect(jar.delete).toHaveBeenCalledWith("kairo-demande");
  });

  it("téléphone seulement : la demande, et la suite sans courriel", async () => {
    lireEntree.mockResolvedValue(null);
    lirePagePublique.mockResolvedValue(PAGE);
    base();
    expect(await inscrire(SAISIE, formulaire({ contact: "450 555-0142" }))).toEqual({
      etat: "demande",
      avecCourriel: false,
    });
    expect(appels("submit_registration_request")[0]?.[1]).toMatchObject({
      p_email: null,
      p_phone: "450 555-0142",
    });
  });

  it("un code régénéré ou faux : rien n'est écrit", async () => {
    lireEntree.mockResolvedValue(null);
    lirePagePublique.mockResolvedValue(null);
    expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "saisie", erreur: "entree" });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("la base refuse (code révoqué entre-temps, limite du jour) : erreur, le cookie reste", async () => {
    lireEntree.mockResolvedValue(null);
    lirePagePublique.mockResolvedValue(PAGE);
    base({ submit_registration_request: { data: null, error: { code: "54000", message: "x" } } });
    expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "saisie", erreur: "technique" });
    expect(jar.delete).not.toHaveBeenCalledWith("kairo-demande");
  });

  it("au prochain scan du QR tournant, le même numéro reprend la fiche validée : aucune deuxième fiche", async () => {
    session.auth.signInWithPassword.mockResolvedValue({ error: null });
    base({ claim_phone_person: { data: "a0000000-0000-4000-8000-0000000000aa", error: null } });
    expect(await inscrire(SAISIE, formulaire({ contact: "450 555-0142" }))).toEqual({
      etat: "connecte",
    });
    expect(appels("claim_phone_person")[0]?.[1]).toEqual({
      p_church: EGLISE,
      p_phone: "450 555-0142",
      p_user: NOUVEAU,
    });
    expect(appels("register_newcomer")).toHaveLength(0);
    expect(jar.set).toHaveBeenCalledWith("kairo-entree", "utilisee", expect.anything());
  });
});

it("le journal ne contient ni nom, ni courriel, ni téléphone", async () => {
  base({ register_newcomer: { data: null, error: { code: "23514", message: "x" } } });
  await inscrire(SAISIE, formulaire());
  await inscrire(SAISIE, formulaire({ contact: "450 555-0142" }));
  const lignes = journal.mock.calls.map((c) => String(c[0])).join("\n");
  expect(lignes).not.toMatch(/grace|koffi|exemple|555/i);
  expect(lignes).toContain("inscription.fiche_refusee");
});

it("invitation avec validation : fiche sans compte, aucun Auth ni code avant approbation", async () => {
  jar.get.mockImplementation((name: string) => ({
    value: name === "kairo-entree" ? "cookie-signe" : "a".repeat(43),
  }));
  invitationHelpers.readMemberInvitation.mockResolvedValue({
    slug: "saint-hyacinthe",
    email: "grace.k@exemple.test",
  });
  admin.rpc.mockImplementation(async (name: string) => ({
    data:
      name === "church_id_by_slug"
        ? EGLISE
        : name === "submit_member_invitation"
          ? [{ invitation_id: "invitation", needs_approval: true }]
          : null,
    error: null,
  }));
  expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "validation" });
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  expect(invitationHelpers.activateMemberInvitation).not.toHaveBeenCalled();
  expect(session.auth.signInWithOtp).not.toHaveBeenCalled();
});
it("invitation : le courriel ne peut pas être remplacé par celui d'un tiers", async () => {
  jar.get.mockImplementation((name: string) => ({
    value: name === "kairo-entree" ? "cookie-signe" : "a".repeat(43),
  }));
  invitationHelpers.readMemberInvitation.mockResolvedValue({
    slug: "saint-hyacinthe",
    email: "autre@test.local",
  });
  expect(await inscrire(SAISIE, formulaire())).toEqual({ etat: "saisie", erreur: "entree" });
  expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
});

// V04-14 · La preuve physique est issue du cookie, jamais des champs soumis.
it("inscrit et pointe dans une seule RPC, avec seulement les enfants cochés", async () => {
  lireEntree.mockResolvedValue({
    community: COMMUNAUTE.id,
    slug: "saint-hyacinthe",
    service: EGLISE,
    scannedAt: Date.now(),
  });
  base({
    register_newcomer_with_attendance: {
      data: [{ membership_id: NOUVEAU, attendance_recorded: true }],
      error: null,
    },
  });
  const result = await inscrire(
    SAISIE,
    formulaire({
      contact: "+15555550199",
      enfants: JSON.stringify([{ prenom: "Petit fictif", naissance: "2021-01-01", present: true }]),
      consentementParental: "oui",
    }),
  );
  expect(result).toEqual({ etat: "sansCourriel", presence: "recorded" });
  expect(appels("register_newcomer_with_attendance")[0]?.[1]).toMatchObject({
    p_service: EGLISE,
    p_children: [{ first_name: "Petit fictif", birth_date: "2021-01-01", present: true }],
  });
});
it("la continuation périmée pour la présence termine tout de même l'inscription", async () => {
  lireEntree.mockResolvedValue({
    community: COMMUNAUTE.id,
    slug: "saint-hyacinthe",
    service: EGLISE,
    scannedAt: Date.now() - 1200001,
  });
  base({
    register_newcomer_with_attendance: {
      data: [{ membership_id: NOUVEAU, attendance_recorded: false }],
      error: null,
    },
  });
  expect(await inscrire(SAISIE, formulaire({ contact: "+15555550198" }))).toEqual({
    etat: "sansCourriel",
    presence: "rescan",
  });
});

it("ouvre une continuation d'une heure uniquement depuis un scan de culte frais", async () => {
  lireEntree.mockResolvedValue({
    community: COMMUNAUTE.id,
    slug: "saint-hyacinthe",
    service: EGLISE,
    scannedAt: Date.now(),
  });
  await beginRegistration();
  expect(jar.set).toHaveBeenCalledWith(
    "kairo-inscription",
    expect.any(String),
    expect.objectContaining({ httpOnly: true, maxAge: 3600 }),
  );
});
it("ne prolonge pas une invitation ou une entrée expirée", async () => {
  lireEntree.mockResolvedValue(null);
  await beginRegistration();
  expect(jar.set).not.toHaveBeenCalled();
});
