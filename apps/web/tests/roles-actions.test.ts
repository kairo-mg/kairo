import type * as EmailModule from "../lib/email";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-14 · Les actions des rôles : formulaire validé (Zod) AVANT la base, une seule fonction de la base appelée, erreurs
// de la base traduites (refus, doublon), avis au pasteur principal et à la personne, avis manqué sans effet sur le
// changement, rien de personnel dans le journal.
const { getServerSupabase, getAdminChurches, getActiveChurchAuthority, sendEmail } = vi.hoisted(
  () => ({
    getActiveChurchAuthority: vi.fn(),
    getServerSupabase: vi.fn(),
    getAdminChurches: vi.fn(),
    sendEmail: vi.fn(),
  }),
);
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/auth", () => ({ getAdminChurches, getActiveChurchAuthority }));
vi.mock("../lib/email", async (original) => ({
  ...(await original<typeof EmailModule>()),
  sendEmail,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string, valeurs?: Record<string, string>) =>
    valeurs ? `${cle} ${JSON.stringify(valeurs)}` : cle,
}));

import {
  deciderProposition,
  donnerRole,
  nommerResponsable,
  proposerRole,
  retirerRole,
  transfererPasteurPrincipal,
} from "../app/admin/(espace)/roles/actions";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const APPARTENANCE = "ae000000-0000-4000-8000-000000000009";
const PERSONNE = "ad000000-0000-4000-8000-000000000009";
const ROLE = "af000000-0000-4000-8000-000000000005";
const PROPOSITION = "e0000000-0000-4000-8000-000000000001";

// Ce que la RLS laisse lire, table par table
const LIGNES: Record<string, unknown> = {
  memberships: { person_id: PERSONNE, church_id: EGLISE },
  persons: { first_name: "Fidèle", last_name: "Test" },
  tribes: { name: "Tribu 1" },
  departments: { name: "Chantres (fictif)" },
  member_roles: { membership_id: APPARTENANCE, role: "treasurer" },
  role_proposals: { membership_id: APPARTENANCE, role: "treasurer" },
};
const rpc = vi.fn();
// Lot R2 · L'église a-t-elle un pasteur principal (member_roles, is_lead) ? Vrai par défaut.
let avecPrincipal = true;
const supabase = {
  rpc,
  from: (table: string) => {
    let chercheLePrincipal = false;
    const requete = {
      select: () => requete,
      eq: (colonne: string) => {
        if (colonne === "is_lead") chercheLePrincipal = true;
        return requete;
      },
      is: () => requete,
      limit: () => requete,
      maybeSingle: async () => ({
        data: chercheLePrincipal && !avecPrincipal ? null : (LIGNES[table] ?? null),
        error: null,
      }),
    };
    return requete;
  },
};
const SUPER_ADMIN = { eglise: { id: EGLISE }, isSuperAdmin: true, isPrincipalPastor: false };

function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  return f;
}
const PRET = { etat: "pret" } as const;
const DESTINATAIRES = [
  { kind: "principal", email: "pasteur@test.local", first_name: "Pasteur" },
  { kind: "person", email: "fidele@test.local", first_name: "Fidèle" },
];

beforeEach(() => {
  vi.clearAllMocks();
  avecPrincipal = true;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue(supabase);
  getAdminChurches.mockResolvedValue([
    {
      id: EGLISE,
      name: "Vases d'honneur Saint-Hyacinthe",
      timezone: "America/Toronto",
      isSuperAdmin: true,
    },
  ]);
  rpc.mockImplementation(async (fonction: string) =>
    fonction === "role_change_recipients"
      ? { data: DESTINATAIRES, error: null }
      : { data: "af000000-0000-4000-8000-0000000000aa", error: null },
  );
  sendEmail.mockResolvedValue(undefined);
  getActiveChurchAuthority.mockResolvedValue({ isSuperAdmin: false, isPrincipalPastor: true });
});

describe("donnerRole", () => {
  it("valide, appelle grant_role, avertit le pasteur principal ET la personne", async () => {
    expect(
      await donnerRole(PRET, formulaire({ membershipId: APPARTENANCE, role: "media" })),
    ).toEqual({ etat: "fait", message: "succes" });
    expect(rpc).toHaveBeenCalledWith("grant_role", { p_membership: APPARTENANCE, p_role: "media" });
    expect(rpc).toHaveBeenCalledWith("role_change_recipients", {
      p_church: EGLISE,
      p_person: PERSONNE,
    });
    expect(sendEmail.mock.calls.map(([c]) => c.to)).toEqual([
      "pasteur@test.local",
      "fidele@test.local",
    ]);
    const texte = sendEmail.mock.calls[0]![0].text as string;
    expect(texte).toContain("courriel.attribue");
    expect(texte).toContain("Fidèle Test");
  });

  it.each([
    ["un rôle inconnu", { membershipId: APPARTENANCE, role: "roi" }],
    [
      "un rôle de tribu (périmètre requis, 0.3.0)",
      { membershipId: APPARTENANCE, role: "tribe_leader" },
    ],
    ["une appartenance qui n'est pas un identifiant", { membershipId: "x", role: "media" }],
  ])("%s : « formulaire », la base n'est pas appelée", async (_cas, champs) => {
    expect(await donnerRole(PRET, formulaire(champs))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("la base refuse (42501 : pas le droit) : « refus », aucun avis", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "Seul le pasteur principal…" },
    });
    expect(
      await donnerRole(PRET, formulaire({ membershipId: APPARTENANCE, role: "treasurer" })),
    ).toEqual({ etat: "erreur", erreur: "refus" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("la base refuse (23505 : déjà ce rôle) : « deja »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505" } });
    expect(
      await donnerRole(PRET, formulaire({ membershipId: APPARTENANCE, role: "media" })),
    ).toEqual({ etat: "erreur", erreur: "deja" });
  });

  it("un avis qui ne part pas n'annule PAS le changement (déjà fait et journalisé)", async () => {
    sendEmail.mockRejectedValue(new Error("Resend indisponible"));
    expect(
      await donnerRole(PRET, formulaire({ membershipId: APPARTENANCE, role: "media" })),
    ).toEqual({ etat: "fait", message: "succes" });
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).toContain("roles.avis_non_envoye");
  });

  it("une seule fois par adresse (le pasteur principal est aussi la personne concernée)", async () => {
    rpc.mockImplementation(async (fonction: string) =>
      fonction === "role_change_recipients"
        ? { data: [DESTINATAIRES[0], { ...DESTINATAIRES[0], kind: "person" }], error: null }
        : { data: "id", error: null },
    );
    await donnerRole(PRET, formulaire({ membershipId: APPARTENANCE, role: "media" }));
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe("proposerRole, retirerRole, deciderProposition, transfererPasteurPrincipal", () => {
  it("proposer : propose_role, message de proposition, avis « propose »", async () => {
    expect(
      await proposerRole(PRET, formulaire({ membershipId: APPARTENANCE, role: "treasurer" })),
    ).toEqual({ etat: "fait", message: "succesProposition" });
    expect(rpc).toHaveBeenCalledWith("propose_role", {
      p_membership: APPARTENANCE,
      p_role: "treasurer",
    });
    expect(sendEmail.mock.calls[0]![0].text).toContain("courriel.propose");
  });

  it("super admin, l'église a un pasteur principal : la proposition part", async () => {
    getActiveChurchAuthority.mockResolvedValue(SUPER_ADMIN);
    expect(
      await proposerRole(PRET, formulaire({ membershipId: APPARTENANCE, role: "pastor" })),
    ).toEqual({ etat: "fait", message: "succesProposition" });
    expect(rpc).toHaveBeenCalledWith("propose_role", {
      p_membership: APPARTENANCE,
      p_role: "pastor",
    });
  });

  it("lot R2 · super admin, SANS pasteur principal : « sansPrincipal », ni base ni courriel", async () => {
    getActiveChurchAuthority.mockResolvedValue(SUPER_ADMIN);
    avecPrincipal = false;
    expect(
      await proposerRole(PRET, formulaire({ membershipId: APPARTENANCE, role: "pastor" })),
    ).toEqual({ etat: "erreur", erreur: "sansPrincipal" });
    expect(rpc).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("retirer : revoke_role, avis « retire » avec le rôle lu AVANT le retrait", async () => {
    expect(await retirerRole(PRET, formulaire({ roleId: ROLE }))).toEqual({
      etat: "fait",
      message: "succes",
    });
    expect(rpc).toHaveBeenCalledWith("revoke_role", { p_role_id: ROLE });
    expect(sendEmail.mock.calls[0]![0].text).toContain("courriel.retire");
    expect(sendEmail.mock.calls[0]![0].text).toContain(`"role":"nomsRoles.treasurer"`);
  });

  it("retirer un rôle mal désigné : « formulaire », la base n'est pas appelée", async () => {
    expect(await retirerRole(PRET, formulaire({ roleId: "1 or 1=1" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["confirmer", true, "courriel.attribue"],
    ["refuser", false, "courriel.refuse"],
  ])(
    "décider « %s » : decide_role_proposal(p_confirm = %s), avis « %s »",
    async (decision, confirm, avis) => {
      await deciderProposition(PRET, formulaire({ proposalId: PROPOSITION, decision }));
      expect(rpc).toHaveBeenCalledWith("decide_role_proposal", {
        p_proposal: PROPOSITION,
        p_confirm: confirm,
      });
      expect(sendEmail.mock.calls[0]![0].text).toContain(avis);
    },
  );

  it("transférer SANS la case de confirmation : refusé avant la base", async () => {
    expect(
      await transfererPasteurPrincipal(PRET, formulaire({ membershipId: APPARTENANCE })),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("transférer avec la confirmation : transfer_principal_pastor, avis « transfere »", async () => {
    expect(
      await transfererPasteurPrincipal(
        PRET,
        formulaire({ membershipId: APPARTENANCE, confirmation: "oui" }),
      ),
    ).toEqual({ etat: "fait", message: "succes" });
    expect(rpc).toHaveBeenCalledWith("transfer_principal_pastor", { p_membership: APPARTENANCE });
    expect(sendEmail.mock.calls[0]![0].text).toContain("courriel.transfere");
  });
});

it("le journal ne contient ni courriel ni nom", async () => {
  rpc.mockResolvedValue({
    data: null,
    error: { code: "42501", message: "refus pour fidele@test.local" },
  });
  await donnerRole(PRET, formulaire({ membershipId: APPARTENANCE, role: "treasurer" }));
  const journal = JSON.stringify(vi.mocked(console.warn).mock.calls);
  expect(journal).toContain("roles.attribution_refusee");
  for (const secret of ["fidele@test.local", "Fidèle Test"]) expect(journal).not.toContain(secret);
});

describe("nommerResponsable (V03-10)", () => {
  const TRIBU = "d1000000-0000-4000-8000-000000000001";
  const DEPT = "df000000-0000-4000-8000-000000000001";

  it("pasteur principal, une tribu : grant_role(tribe_leader, tribu), avis avec le nom du groupe", async () => {
    expect(
      await nommerResponsable(
        PRET,
        formulaire({ membershipId: APPARTENANCE, groupe: `tribe:${TRIBU}` }),
      ),
    ).toEqual({ etat: "fait", message: "succes" });
    expect(rpc).toHaveBeenCalledWith("grant_role", {
      p_membership: APPARTENANCE,
      p_role: "tribe_leader",
      p_scope_type: "tribe",
      p_scope_id: TRIBU,
    });
    expect(sendEmail.mock.calls[0]![0].text).toContain("Tribu 1");
  });

  it("super admin, une tribu : il PROPOSE (rôle sensible)", async () => {
    getActiveChurchAuthority.mockResolvedValue(SUPER_ADMIN);
    expect(
      await nommerResponsable(
        PRET,
        formulaire({ membershipId: APPARTENANCE, groupe: `tribe:${TRIBU}` }),
      ),
    ).toEqual({ etat: "fait", message: "succesProposition" });
    expect(rpc).toHaveBeenCalledWith(
      "propose_role",
      expect.objectContaining({ p_role: "tribe_leader" }),
    );
    expect(rpc).not.toHaveBeenCalledWith("grant_role", expect.anything());
  });

  it("super admin, un département : il nomme directement", async () => {
    getActiveChurchAuthority.mockResolvedValue(SUPER_ADMIN);
    await nommerResponsable(
      PRET,
      formulaire({ membershipId: APPARTENANCE, groupe: `department:${DEPT}` }),
    );
    expect(rpc).toHaveBeenCalledWith(
      "grant_role",
      expect.objectContaining({ p_role: "dept_leader", p_scope_id: DEPT }),
    );
  });

  it("lot R2 · super admin SANS pasteur principal : une tribu est refusée, un département passe", async () => {
    getActiveChurchAuthority.mockResolvedValue(SUPER_ADMIN);
    avecPrincipal = false;
    expect(
      await nommerResponsable(
        PRET,
        formulaire({ membershipId: APPARTENANCE, groupe: `tribe:${TRIBU}` }),
      ),
    ).toEqual({ etat: "erreur", erreur: "sansPrincipal" });
    expect(rpc).not.toHaveBeenCalled();
    expect(
      await nommerResponsable(
        PRET,
        formulaire({ membershipId: APPARTENANCE, groupe: `department:${DEPT}` }),
      ),
    ).toEqual({ etat: "fait", message: "succes" });
    expect(rpc).toHaveBeenCalledWith(
      "grant_role",
      expect.objectContaining({ p_role: "dept_leader", p_scope_id: DEPT }),
    );
  });

  it("un groupe mal formé : « formulaire », la base n'est pas appelée", async () => {
    expect(
      await nommerResponsable(PRET, formulaire({ membershipId: APPARTENANCE, groupe: "club:x" })),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(rpc).not.toHaveBeenCalled();
  });
});
