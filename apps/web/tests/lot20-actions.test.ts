import { beforeEach, describe, expect, it, vi } from "vitest";

// V06-04, V06-08 · Notifications, courriels d'annonces, désabonnement : entrées revalidées (règle 4), la base décide,
// jamais un jeton dans le journal.
const { getServerSupabase, getCurrentCommunity } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getCurrentCommunity: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));

import { seDesabonner } from "../app/desabonnement/actions";
import { changerCourriels } from "../app/(fidele)/moi/actions";
import { marquerLue, toutMarquerLu } from "../app/(fidele)/notifications/actions";

const rpc = vi.fn();
const PRET = { etat: "pret" } as const;
const JETON = `ae000003-0000-4000-8000-000000000001.${"a".repeat(43)}`;
const form = (valeurs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
  return f;
};

let journal: { mock: { calls: unknown[][] } };
beforeEach(() => {
  vi.clearAllMocks();
  journal = vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  getCurrentCommunity.mockResolvedValue({ id: "0a000000-0000-4000-8000-000000000001" });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("notifications (V06-04)", () => {
  it("marquer une notification comme lue", async () => {
    const id = "a3000000-0000-4000-8000-000000000001";
    expect(await marquerLue(PRET, form({ notificationId: id }))).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("mark_notification_read", { p_notification: id });
  });
  it("un identifiant mal formé : refusé sans appeler la base", async () => {
    expect(await marquerLue(PRET, form({ notificationId: "x" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("tout marquer comme lu, dans la communauté de l'adresse", async () => {
    expect(await toutMarquerLu()).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("mark_all_notifications_read", {
      p_community: "0a000000-0000-4000-8000-000000000001",
    });
  });
});

describe("courriels d'annonces (V06-08)", () => {
  it("s'abonner, pour une église", async () => {
    const churchId = "0c000000-0000-4000-8000-000000000001";
    expect(await changerCourriels(PRET, form({ churchId, consent: "oui" }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("set_my_email_announcements", {
      p_church: churchId,
      p_consent: true,
    });
  });
  // Lot E2 · Une adresse pas encore confirmée (connexion directe après l'inscription) ne reçoit pas d'annonces
  it("adresse pas encore confirmée : s'abonner est refusé, se désabonner reste possible", async () => {
    const churchId = "0c000000-0000-4000-8000-000000000001";
    getServerSupabase.mockResolvedValue({
      rpc,
      auth: {
        getClaims: async () => ({
          data: { claims: { app_metadata: { adresse_a_confirmer: true } } },
        }),
      },
    });
    expect(await changerCourriels(PRET, form({ churchId, consent: "oui" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(await changerCourriels(PRET, form({ churchId, consent: "non" }))).toEqual({
      etat: "fait",
    });
  });
  it("sans courriel (23514) : « formulaire »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "x" } });
    expect(
      await changerCourriels(
        PRET,
        form({ churchId: "0c000000-0000-4000-8000-000000000001", consent: "oui" }),
      ),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
  });
  it("une valeur inconnue : refusée sans appeler la base", async () => {
    expect(
      await changerCourriels(
        PRET,
        form({ churchId: "0c000000-0000-4000-8000-000000000001", consent: "peut-être" }),
      ),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("désabonnement (V06-08)", () => {
  it("un lien valable : désabonné, avec le nom de l'église", async () => {
    rpc.mockResolvedValue({ data: "Vases d'honneur Saint-Hyacinthe", error: null });
    expect(await seDesabonner(PRET, form({ jeton: JETON }))).toEqual({
      etat: "fait",
      eglise: "Vases d'honneur Saint-Hyacinthe",
    });
    expect(rpc).toHaveBeenCalledWith("unsubscribe_email_announcements", { p_token: JETON });
  });
  it("une signature refusée par la base : « invalide »", async () => {
    expect(await seDesabonner(PRET, form({ jeton: JETON }))).toEqual({ etat: "invalide" });
  });
  it("un jeton mal formé : « invalide » sans appeler la base", async () => {
    expect(await seDesabonner(PRET, form({ jeton: "<script>" }))).toEqual({ etat: "invalide" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("jamais le jeton dans le journal", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: JETON } });
    await seDesabonner(PRET, form({ jeton: JETON }));
    expect(journal.mock.calls.map((c) => String(c[0])).join("\n")).not.toContain("a".repeat(43));
  });
});
