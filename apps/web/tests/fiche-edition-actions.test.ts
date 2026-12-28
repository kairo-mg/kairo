import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot H1 · Corriger la fiche et le foyer : entrée revalidée (règle 4), église ACTIVE prise côté serveur (jamais du
// formulaire), confirmations exigées ; la base décide et ses refus deviennent des messages.
const { getServerSupabase, getActiveChurchAuthority } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getActiveChurchAuthority: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority }));
vi.mock("../lib/community", () => ({ getCurrentCommunity: async () => ({ cell: "ca-central" }) }));
// Décision 35 · La clé secrète : reporter sur le compte le courriel que l'accueil ajoute
// Jamais de lecture directe des tables (en production, service_role n'y a aucun droit) : seulement la fonction
// account_for_membership_email, qui rend le compte de la fiche.
const admin = vi.hoisted(() => ({
  rpc: vi.fn(),
  auth: { admin: { getUserById: vi.fn(), updateUserById: vi.fn() } },
}));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient: () => admin }));

import {
  ajouterEnfantAuFoyer,
  creerFoyer,
  dissoudreFoyer,
  modifierFicheAdmin,
  retirerDuFoyer,
} from "../app/admin/(espace)/fideles/fiche-edition-actions";

const rpc = vi.fn();
const PRET = { etat: "pret" } as const;
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const ID = "ae000000-0000-4000-8000-000000000009";
const ENFANT = "ae000002-0000-4000-8000-000000000001";
const LIGNE = "a8000000-0000-4000-8000-000000000002";
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};
const fiche = { membershipId: ID, firstName: " Marie ", lastName: "Fictive", phone: "", email: "" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  getActiveChurchAuthority.mockResolvedValue({ eglise: { id: EGLISE } });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("modifierFicheAdmin", () => {
  it("l'accueil : le nom et les coordonnées, sans le sexe ni la date de naissance", async () => {
    expect(
      await modifierFicheAdmin(PRET, form({ ...fiche, sex: "female", birthDate: "1990-01-01" })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("admin_update_person", {
      p_church: EGLISE,
      p_membership: ID,
      p_first_name: "Marie",
      p_last_name: "Fictive",
      p_phone: null,
      p_email: null,
      p_private: false,
    });
  });
  it("le pasteur : aussi le sexe et la date de naissance", async () => {
    await modifierFicheAdmin(
      PRET,
      form({ ...fiche, prive: "oui", sex: "female", birthDate: "1990-01-01" }),
    );
    expect(rpc).toHaveBeenCalledWith(
      "admin_update_person",
      expect.objectContaining({ p_private: true, p_sex: "female", p_birth_date: "1990-01-01" }),
    );
  });
  it("un champ invalide : refusé sans appeler la base", async () => {
    expect(await modifierFicheAdmin(PRET, form({ ...fiche, email: "pas-un-courriel" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("les refus de la base : courriel d'un compte (lie), courriel déjà pris (deja), droit (refus)", async () => {
    for (const [code, erreur] of [
      ["23503", "lie"],
      ["23505", "deja"],
      ["42501", "refus"],
    ] as const) {
      rpc.mockResolvedValueOnce({ data: null, error: { code, message: "x" } });
      expect(await modifierFicheAdmin(PRET, form(fiche))).toEqual({ etat: "erreur", erreur });
    }
  });
  it("sans église active : erreur technique, la base n'est pas appelée", async () => {
    getActiveChurchAuthority.mockResolvedValue(null);
    expect(await modifierFicheAdmin(PRET, form(fiche))).toEqual({
      etat: "erreur",
      erreur: "technique",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("foyer", () => {
  it("créer le foyer d'une personne", async () => {
    expect(await creerFoyer(PRET, form({ membershipId: ID }))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("admin_create_household", {
      p_church: EGLISE,
      p_membership: ID,
    });
  });
  it("ajouter un enfant : l'accord du parent est exigé", async () => {
    expect(
      await ajouterEnfantAuFoyer(PRET, form({ membershipId: ID, enfant: ENFANT, accord: "oui" })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("admin_add_household_child", {
      p_church: EGLISE,
      p_responsible_membership: ID,
      p_child_membership: ENFANT,
      p_consent: true,
    });
    rpc.mockClear();
    expect(await ajouterEnfantAuFoyer(PRET, form({ membershipId: ID, enfant: ENFANT }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("retirer : le responsable reste (23503 : « lie »)", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23503", message: "x" } });
    expect(await retirerDuFoyer(PRET, form({ membershipId: ID, ligne: LIGNE }))).toEqual({
      etat: "erreur",
      erreur: "lie",
    });
    expect(rpc).toHaveBeenCalledWith("admin_remove_household_member", {
      p_church: EGLISE,
      p_member: LIGNE,
    });
  });
  it("dissoudre : seulement avec la confirmation", async () => {
    expect(await dissoudreFoyer(PRET, form({ membershipId: ID }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(await dissoudreFoyer(PRET, form({ membershipId: ID, confirmation: "oui" }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("admin_archive_household", {
      p_church: EGLISE,
      p_responsible_membership: ID,
    });
  });
});

describe("décision 35 : l'accueil ajoute un courriel à une personne inscrite avec son téléphone", () => {
  const COMPTE = "ab000000-0000-4000-8000-0000000000aa";
  beforeEach(() => {
    admin.rpc.mockResolvedValue({ data: COMPTE, error: null });
    admin.auth.admin.getUserById.mockResolvedValue({
      data: { user: { email: "x@sans-courriel.invalid" } },
    });
    admin.auth.admin.updateUserById.mockResolvedValue({ error: null });
  });

  it("le compte à l'adresse interne reçoit ce courriel, « à confirmer » (connexion par code ensuite)", async () => {
    expect(await modifierFicheAdmin(PRET, form({ ...fiche, email: "marie@exemple.test" }))).toEqual(
      { etat: "fait" },
    );
    expect(admin.rpc).toHaveBeenCalledWith("account_for_membership_email", {
      p_church: EGLISE,
      p_membership: ID,
      p_email: "marie@exemple.test",
    });
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith(COMPTE, {
      email: "marie@exemple.test",
      email_confirm: true,
      app_metadata: { adresse_a_confirmer: true },
    });
  });

  it("un compte qui a déjà un vrai courriel n'est jamais touché", async () => {
    admin.auth.admin.getUserById.mockResolvedValue({
      data: { user: { email: "marie@exemple.test" } },
    });
    await modifierFicheAdmin(PRET, form({ ...fiche, email: "marie@exemple.test" }));
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("la base a refusé la fiche : le compte n'est pas touché", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23503", message: "x" } });
    await modifierFicheAdmin(PRET, form({ ...fiche, email: "marie@exemple.test" }));
    expect(admin.rpc).not.toHaveBeenCalled();
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("ce courriel est déjà celui d'un autre compte : « déjà »", async () => {
    admin.auth.admin.updateUserById.mockResolvedValue({ error: { code: "email_exists" } });
    expect(await modifierFicheAdmin(PRET, form({ ...fiche, email: "marie@exemple.test" }))).toEqual(
      { etat: "erreur", erreur: "deja" },
    );
  });

  it("la fiche ne porte pas ce courriel ou n'a pas de compte : rien à reporter", async () => {
    admin.rpc.mockResolvedValue({ data: null, error: null });
    expect(await modifierFicheAdmin(PRET, form({ ...fiche, email: "marie@exemple.test" }))).toEqual(
      { etat: "fait" },
    );
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });

  it("la lecture du compte est refusée : une erreur, jamais un « fait » trompeur", async () => {
    admin.rpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "permission denied" },
    });
    expect(await modifierFicheAdmin(PRET, form({ ...fiche, email: "marie@exemple.test" }))).toEqual(
      { etat: "erreur", erreur: "technique" },
    );
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
});
