import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot H2 · Les corrections de l'administration : entrée revalidée (règle 4), confirmations exigées côté serveur, la
// base décide et ses refus deviennent des messages.
const { getServerSupabase, verifierAccesAdmin, getActiveChurchAuthority } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  verifierAccesAdmin: vi.fn(),
  getActiveChurchAuthority: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin }));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority, getActiveChurch: vi.fn() }));

import { corrigerAnnonce, retirerAnnonce } from "../app/admin/(espace)/messages/correction-actions";
import { restaurerGroupe } from "../app/admin/(espace)/structures/actions";
import { retirerDuDepartement } from "../app/admin/(espace)/fideles/fiche-edition-actions";
import { corrigerDon } from "../app/admin/(espace)/dons/actions";
import { restaurerCulte, restaurerTypeCulte } from "../app/admin/(espace)/cultes/actions";
import { addPastoralVisitAddendum } from "../app/admin/(espace)/fideles/pastoral-visit-actions";

const rpc = vi.fn();
const PRET = { etat: "pret" } as const;
const ID = "a1000000-0000-4000-8000-000000000001";
const ID2 = "df000000-0000-4000-8000-000000000001";
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  verifierAccesAdmin.mockResolvedValue({
    ok: true,
    eglise: { id: "0c000000-0000-4000-8000-000000000001" },
  });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("annonces", () => {
  it("corriger : titre et texte nettoyés, envoyés à la base", async () => {
    expect(
      await corrigerAnnonce(PRET, form({ messageId: ID, titre: " Repas ", texte: "Reporté." })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("edit_sent_message", {
      p_message: ID,
      p_title: "Repas",
      p_body: "Reporté.",
    });
  });
  it("corriger : un titre vide est refusé sans appeler la base ; pas l'auteur (42501) : « refus »", async () => {
    expect(await corrigerAnnonce(PRET, form({ messageId: ID, titre: " ", texte: "x" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "x" } });
    expect(await corrigerAnnonce(PRET, form({ messageId: ID, titre: "a", texte: "b" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
  it("retirer : seulement avec la confirmation", async () => {
    expect(await retirerAnnonce(PRET, form({ messageId: ID }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(await retirerAnnonce(PRET, form({ messageId: ID, confirmation: "oui" }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("withdraw_message", { p_message: ID });
  });
});

describe("groupes", () => {
  it("restaurer : un groupe du même nom est actif (23505) : « deja »", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23505", message: "x" } });
    expect(await restaurerGroupe(PRET, form({ type: "tribe", groupId: ID2 }))).toEqual({
      etat: "erreur",
      erreur: "deja",
    });
    expect(rpc).toHaveBeenCalledWith("restore_group", { p_type: "tribe", p_group: ID2 });
  });
  it("retirer d'un département", async () => {
    expect(await retirerDuDepartement(PRET, form({ membershipId: ID, departement: ID2 }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("remove_department_member", {
      p_membership: ID,
      p_department: ID2,
    });
  });
});

describe("dons", () => {
  it("corriger : le montant saisi devient des cents", async () => {
    expect(
      await corrigerDon(
        PRET,
        form({ id: ID, categoryId: ID2, methodId: ID2, montant: "30,50", date: "2026-11-29" }),
      ),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("correct_donation", {
      p_id: ID,
      p_category: ID2,
      p_method: ID2,
      p_amount_cents: 3050,
      p_donated_on: "2026-11-29",
    });
  });
  it("corriger : un montant nul est refusé sans appeler la base", async () => {
    expect(
      await corrigerDon(
        PRET,
        form({ id: ID, categoryId: ID2, methodId: ID2, montant: "0", date: "2026-11-29" }),
      ),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("cultes", () => {
  it("restaurer un culte, un type", async () => {
    expect(await restaurerCulte(PRET, form({ id: ID }))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("restore_service", { p_id: ID });
    expect(await restaurerTypeCulte(PRET, form({ id: ID }))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("restore_service_type", { p_id: ID });
  });
  it("un identifiant invalide : refusé sans appeler la base", async () => {
    expect(await restaurerCulte(PRET, form({ id: "1" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("visites", () => {
  it("ajouter une précision ; vide : refusé sans appeler la base", async () => {
    rpc.mockResolvedValueOnce({ data: ID2, error: null });
    expect(await addPastoralVisitAddendum({ visitId: ID, body: " Précision. " })).toBe(true);
    expect(rpc).toHaveBeenCalledWith("add_pastoral_visit_addendum", {
      p_visit: ID,
      p_body: "Précision.",
    });
    rpc.mockClear();
    expect(await addPastoralVisitAddendum({ visitId: ID, body: "  " })).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});
