import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 24 · Notifications Web Push (V06-18) : la file (préférences et heures calmes décidées par la base), le texte de
// chaque notification, la route réveillée par la base (secret partagé), les actions de la personne (Zod, règle 4) et la
// déconnexion qui retire l'appareil. La clé secrète ne sert qu'à la file.
const { getServerSupabase, getCurrentPerson, createAdminClient, cookieStore, sendNotification } =
  vi.hoisted(() => ({
    getServerSupabase: vi.fn(),
    getCurrentPerson: vi.fn(),
    createAdminClient: vi.fn(),
    cookieStore: { set: vi.fn(), delete: vi.fn() },
    sendNotification: vi.fn(),
  }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient }));
vi.mock("../lib/auth", () => ({ getCurrentPerson }));
// Lot P2 · L'église de la personne (my_home_church) : testée dans fidele.test.ts ; ici, celle de la communauté fictive
vi.mock("../lib/community", () => ({
  getCurrentCommunity: async () => ({ id: "0a000000-0000-4000-8000-000000000001" }),
}));
vi.mock("../lib/fidele", () => ({
  egliseDuFidele: async () => "0c000000-0000-4000-8000-000000000001",
}));
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));
vi.mock("web-push", () => ({ default: { sendNotification } }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string, valeurs?: Record<string, unknown>) =>
    valeurs ? `${cle} ${JSON.stringify(valeurs)}` : cle,
}));

import {
  changerAvertissementDirect,
  enregistrerAppareil,
  enregistrerPreferences,
  retirerAppareil,
} from "../app/(fidele)/moi/reglages/actions";
import { POST as reveil } from "../app/api/push/file/route";
import { POST as deconnexion } from "../app/auth/deconnexion/route";
import { configurationPush } from "../lib/push/config";
import { contenuPush, type LignePush } from "../lib/push/contenu";
import { envoyerAvecWebPush, traiterFilePush, type EnvoyerPush } from "../lib/push/file";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const PERSONNE = "ad000000-0000-4000-8000-000000000009";
const APPAREIL = "a2400000-0000-4000-8000-0000000000a1";
const CONFIG = {
  publique: `B${"A".repeat(86)}`,
  privee: "a".repeat(43),
  sujet: "mailto:test@kairo.local",
};
const ABONNEMENT = {
  endpoint: "https://push.exemple.test/abonnement/1",
  keys: { p256dh: `B${"A".repeat(86)}`, auth: "a".repeat(22) },
};
const rpc = vi.fn();
const PRET = { etat: "pret" } as const;

const ligne = (modif: Partial<LignePush>): LignePush => ({
  notification_id: "a2400000-0000-4000-8000-000000000011",
  kind: "live",
  community_id: "0a000000-0000-4000-8000-000000000001",
  locale: "fr",
  church_name: "Vases d'honneur Saint-Hyacinthe",
  message_id: null as unknown as string,
  message_title: null as unknown as string,
  live_platforms: ["Facebook", "YouTube"],
  first_name: null as unknown as string,
  last_name: null as unknown as string,
  weeks_absent: null as unknown as number,
  birthday_on: null as unknown as string,
  notice_action: null as unknown as string,
  notice_subject: null as unknown as string,
  notice_role: null as unknown as string,
  notice_scope: null as unknown as string,
  subscriptions: [
    { endpoint: "https://push.exemple.test/a", p256dh: "p", auth: "x" },
    { endpoint: "https://push.exemple.test/b", p256dh: "p", auth: "x" },
  ],
  ...modif,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc, from: vi.fn(() => requeteEglise) });
  getCurrentPerson.mockResolvedValue({ id: PERSONNE, firstName: "Fidèle", lastName: "Test" });
  rpc.mockResolvedValue({ data: null, error: null });
});
const requeteEglise = {
  select: () => requeteEglise,
  eq: () => requeteEglise,
  is: () => requeteEglise,
  order: () => requeteEglise,
  limit: async () => ({ data: [{ church_id: EGLISE }] }),
};

describe("la configuration VAPID", () => {
  it("complète : les notifications sont allumées", () => {
    expect(
      configurationPush({
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: CONFIG.publique,
        VAPID_PRIVATE_KEY: CONFIG.privee,
        VAPID_SUBJECT: CONFIG.sujet,
      }),
    ).toEqual(CONFIG);
  });
  it("absente ou invalide : éteintes", () => {
    expect(configurationPush({})).toBeNull();
    expect(
      configurationPush({
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: CONFIG.publique,
        VAPID_PRIVATE_KEY: "court",
        VAPID_SUBJECT: CONFIG.sujet,
      }),
    ).toBeNull();
    expect(
      configurationPush({
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: CONFIG.publique,
        VAPID_PRIVATE_KEY: CONFIG.privee,
        VAPID_SUBJECT: "personne",
      }),
    ).toBeNull();
  });
});

describe("le texte d'une notification", () => {
  const t = (cle: string, valeurs?: Record<string, string | number>) =>
    valeurs ? `${cle} ${JSON.stringify(valeurs)}` : cle;
  const format = { list: (v: string[]) => v.join(" et "), jour: (d: string) => `jour ${d}` };
  it("le direct ouvre la page Direct, et remplace un direct précédent", () => {
    const c = contenuPush(ligne({}), t, format);
    expect(c.title).toBe("Vases d'honneur Saint-Hyacinthe");
    expect(c.body).toContain("Facebook et YouTube");
    expect(c).toMatchObject({ url: "/direct", tag: "kairo-direct" });
  });
  it("un message ouvre le message", () => {
    const c = contenuPush(
      ligne({ kind: "message", message_id: "m1", message_title: "Soirée de prière" }),
      t,
      format,
    );
    expect(c.body).toContain("Soirée de prière");
    expect(c.url).toBe("/messages/m1");
  });
  it("un avis d'accès dit qui et quoi, jamais plus", () => {
    const c = contenuPush(
      ligne({
        kind: "access_notice",
        notice_action: "revoked",
        notice_subject: "Adjoint Test",
        notice_scope: "pastoral_notes",
      }),
      t,
      format,
    );
    expect(c.body).toBe('avis.accesRetire {"nom":"Adjoint Test","portee":"pastoral_notes"}');
    expect(c.url).toBe("/notifications");
  });
  it("un rôle sensible", () => {
    const c = contenuPush(
      ligne({
        kind: "role_notice",
        notice_action: "granted",
        notice_subject: "F T",
        notice_role: "treasurer",
      }),
      t,
      format,
    );
    expect(c.body).toBe('avis.roleAttribue {"nom":"F T","role":"treasurer"}');
  });
});

describe("la file des notifications poussées (V06-18)", () => {
  const admin = { rpc: vi.fn() };
  it("sans clés VAPID : rien n'est pris", async () => {
    const r = await traiterFilePush(admin as never, { configuration: null });
    expect(r).toEqual({ parties: 0, echecs: 0, expires: 0 });
    expect(admin.rpc).not.toHaveBeenCalled();
  });
  it("partie si un appareil accepte ; un appareil expiré est signalé à la base", async () => {
    admin.rpc.mockImplementation(async (fn: string) =>
      fn === "claim_push_deliveries"
        ? admin.rpc.mock.calls.filter((c) => c[0] === fn).length === 1
          ? {
              data: [
                ligne({}),
                ligne({
                  notification_id: "n2",
                  kind: "message",
                  message_id: "m1",
                  message_title: "T",
                  subscriptions: [
                    { endpoint: "https://push.exemple.test/c", p256dh: "p", auth: "x" },
                  ],
                }),
              ],
              error: null,
            }
          : { data: [], error: null }
        : { data: null, error: null },
    );
    const envoyer = vi.fn<EnvoyerPush>(async (appareil) => ({
      statut: appareil.endpoint.endsWith("/a") ? 201 : appareil.endpoint.endsWith("/b") ? 410 : 500,
    }));
    const r = await traiterFilePush(admin as never, { configuration: CONFIG, envoyer });
    expect(r).toEqual({ parties: 1, echecs: 1, expires: 1 });
    expect(admin.rpc).toHaveBeenCalledWith("finish_push_deliveries", {
      p_sent: ["a2400000-0000-4000-8000-000000000011"],
      p_failed: ["n2"],
      p_expired_endpoints: ["https://push.exemple.test/b"],
    });
    // Le direct : 3 heures de vie, urgent ; le contenu est en JSON (titre, texte, adresse)
    const [, charge, options] = envoyer.mock.calls[0]!;
    expect(options).toMatchObject({ ttl: 10800, urgence: "high" });
    expect(JSON.parse(charge)).toMatchObject({ url: "/direct" });
    const message = envoyer.mock.calls.find((c) => c[0].endpoint.endsWith("/c"))!;
    expect(message[2]).toMatchObject({ ttl: 86400, urgence: "normal" });
  });
  it("la base refuse le lot : on s'arrête", async () => {
    admin.rpc.mockReset();
    admin.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    const r = await traiterFilePush(admin as never, { configuration: CONFIG, envoyer: vi.fn() });
    expect(r.parties).toBe(0);
    expect(admin.rpc).toHaveBeenCalledTimes(1);
  });
  it("l'envoi réel rend le code du service, même en erreur", async () => {
    sendNotification.mockResolvedValueOnce({ statusCode: 201 });
    sendNotification.mockRejectedValueOnce(Object.assign(new Error("Gone"), { statusCode: 410 }));
    sendNotification.mockRejectedValueOnce(new Error("réseau"));
    const appareil = { endpoint: "https://push.exemple.test/a", p256dh: "p", auth: "x" };
    const options = { ttl: 60, urgence: "normal" as const, configuration: CONFIG };
    expect(await envoyerAvecWebPush(appareil, "{}", options)).toEqual({ statut: 201 });
    expect(await envoyerAvecWebPush(appareil, "{}", options)).toEqual({ statut: 410 });
    expect(await envoyerAvecWebPush(appareil, "{}", options)).toEqual({ statut: 0 });
    expect(sendNotification.mock.calls[0]![2]).toMatchObject({
      TTL: 60,
      vapidDetails: {
        subject: CONFIG.sujet,
        publicKey: CONFIG.publique,
        privateKey: CONFIG.privee,
      },
    });
  });
});

describe("le réveil de la file par la base", () => {
  const appel = (autorisation?: string) =>
    reveil(
      new Request("http://localhost:3000/api/push/file", {
        method: "POST",
        headers: autorisation ? { authorization: autorisation } : {},
      }),
    );
  it("sans le bon secret : refusé, la file n'est pas touchée", async () => {
    vi.stubEnv("PUSH_QUEUE_SECRET", "s".repeat(40));
    expect((await appel()).status).toBe(401);
    expect((await appel(`Bearer ${"x".repeat(40)}`)).status).toBe(401);
    expect((await appel("s".repeat(40))).status).toBe(401);
    expect(createAdminClient).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
  it("sans secret configuré (ou trop court) : tout est refusé", async () => {
    vi.stubEnv("PUSH_QUEUE_SECRET", "court");
    expect((await appel("Bearer court")).status).toBe(401);
    vi.unstubAllEnvs();
  });
  it("avec le secret : la file est vidée", async () => {
    vi.stubEnv("PUSH_QUEUE_SECRET", "s".repeat(40));
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "");
    createAdminClient.mockReturnValue({ rpc: vi.fn() });
    const reponse = await appel(`Bearer ${"s".repeat(40)}`);
    expect(reponse.status).toBe(200);
    expect(createAdminClient).toHaveBeenCalledWith("ca-central");
    vi.unstubAllEnvs();
  });
});

describe("cet appareil (actions de la personne)", () => {
  it("un abonnement invalide n'atteint pas la base (règle 4)", async () => {
    expect(
      await enregistrerAppareil({ endpoint: "http://x.test/1", keys: ABONNEMENT.keys }),
    ).toEqual({
      ok: false,
    });
    expect(await enregistrerAppareil("n'importe quoi")).toEqual({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("enregistré pour l'église de la personne ; l'identifiant est gardé dans un cookie protégé", async () => {
    rpc.mockResolvedValue({ data: APPAREIL, error: null });
    expect(await enregistrerAppareil({ ...ABONNEMENT, expirationTime: null })).toEqual({
      ok: true,
    });
    expect(rpc).toHaveBeenCalledWith("save_push_subscription", {
      p_church: EGLISE,
      p_endpoint: ABONNEMENT.endpoint,
      p_p256dh: ABONNEMENT.keys.p256dh,
      p_auth: ABONNEMENT.keys.auth,
    });
    expect(cookieStore.set).toHaveBeenCalledWith(
      "kairo-appareil",
      APPAREIL,
      expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" }),
    );
  });
  it("sans session : refusé", async () => {
    getCurrentPerson.mockResolvedValue(null);
    expect(await enregistrerAppareil(ABONNEMENT)).toEqual({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse : rien n'est gardé", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    expect(await enregistrerAppareil(ABONNEMENT)).toEqual({ ok: false });
    expect(cookieStore.set).not.toHaveBeenCalled();
  });
  it("retirer cet appareil", async () => {
    expect(await retirerAppareil({ endpoint: ABONNEMENT.endpoint })).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("remove_push_subscription", {
      p_endpoint: ABONNEMENT.endpoint,
    });
    expect(cookieStore.delete).toHaveBeenCalledWith("kairo-appareil");
    expect(await retirerAppareil({ endpoint: "javascript:x" })).toEqual({ ok: false });
  });
});

describe("les préférences", () => {
  const form = (valeurs: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(valeurs)) f.set(k, v);
    return f;
  };
  it("les cases et les heures calmes vont à la base", async () => {
    const etat = await enregistrerPreferences(
      PRET,
      form({
        churchId: EGLISE,
        announcements: "on",
        live: "on",
        quietHours: "on",
        quietStart: "21:30",
        quietEnd: "06:30",
      }),
    );
    expect(etat).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("set_my_notification_preferences", {
      p_church: EGLISE,
      p_announcements: true,
      p_groups: false,
      p_live: true,
      p_alerts: false,
      p_quiet_hours: true,
      p_quiet_start: "21:30",
      p_quiet_end: "06:30",
      p_live_during_quiet: false,
    });
  });
  it("une plage vide ou une heure invalide : refusée avant la base", async () => {
    for (const [debut, fin] of [
      ["22:00", "22:00"],
      ["25:00", "07:00"],
    ]) {
      expect(
        await enregistrerPreferences(
          PRET,
          form({ churchId: EGLISE, quietStart: debut!, quietEnd: fin! }),
        ),
      ).toEqual({ etat: "erreur", erreur: "formulaire" });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse (pas membre) : refus", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    const etat = await enregistrerPreferences(
      PRET,
      form({ churchId: EGLISE, quietStart: "22:00", quietEnd: "07:00" }),
    );
    expect(etat).toMatchObject({ etat: "erreur" });
  });
});

describe("la déconnexion (V06-17, V06-18)", () => {
  const auth = { signOut: vi.fn(async () => ({ error: null })) };
  const sortir = (cookie?: string) =>
    deconnexion(
      new NextRequest("http://vdh.localhost:3000/auth/deconnexion", {
        method: "POST",
        headers: {
          host: "vdh.localhost:3000",
          origin: "http://vdh.localhost:3000",
          ...(cookie ? { cookie } : {}),
        },
      }),
    );
  beforeEach(() => {
    getServerSupabase.mockResolvedValue({ auth, rpc });
  });
  it("retire l'appareil de la personne AVANT de fermer la session, et efface les pages gardées", async () => {
    const ordre: string[] = [];
    rpc.mockImplementation(async () => {
      ordre.push("appareil");
      return { data: true, error: null };
    });
    auth.signOut.mockImplementation(async () => {
      ordre.push("session");
      return { error: null };
    });
    const reponse = await sortir(`kairo-appareil=${APPAREIL}`);
    expect(rpc).toHaveBeenCalledWith("remove_push_subscription", { p_id: APPAREIL });
    expect(ordre).toEqual(["appareil", "session"]);
    expect(reponse.headers.get("clear-site-data")).toBe('"cache", "storage"');
    expect(reponse.headers.get("set-cookie")).toContain("kairo-appareil=;");
  });
  it("un cookie trafiqué n'atteint pas la base", async () => {
    await sortir("kairo-appareil=pas-un-uuid");
    expect(rpc).not.toHaveBeenCalled();
    expect(auth.signOut).toHaveBeenCalled();
  });
});

// Lot D2 · L'interrupteur « M'avertir au début du culte » de la page Direct : seule la préférence « live » change
describe("l'avertissement du direct", () => {
  const actuelles = {
    announcements: true,
    groups: false,
    live: true,
    alerts: true,
    quiet_hours: true,
    quiet_start: "22:00:00",
    quiet_end: "07:00:00",
    live_during_quiet: false,
  };
  it("couper : les autres préférences sont renvoyées telles quelles", async () => {
    rpc.mockImplementation(async (nom: string) =>
      nom === "my_notification_preferences"
        ? { data: [actuelles], error: null }
        : { data: null, error: null },
    );
    expect(await changerAvertissementDirect({ churchId: EGLISE, live: false })).toEqual({
      ok: true,
    });
    expect(rpc).toHaveBeenCalledWith("my_notification_preferences", { p_church: EGLISE });
    expect(rpc).toHaveBeenCalledWith("set_my_notification_preferences", {
      p_church: EGLISE,
      p_announcements: true,
      p_groups: false,
      p_live: false,
      p_alerts: true,
      p_quiet_hours: true,
      p_quiet_start: "22:00:00",
      p_quiet_end: "07:00:00",
      p_live_during_quiet: false,
    });
  });
  it("une entrée invalide : refusée avant la base (Zod, règle 4)", async () => {
    for (const entree of [{ churchId: "x", live: true }, { churchId: EGLISE, live: "on" }, null]) {
      expect(await changerAvertissementDirect(entree)).toEqual({ ok: false });
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it("la base refuse la lecture ou l'écriture : refus, rien d'autre n'est écrit", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    expect(await changerAvertissementDirect({ churchId: EGLISE, live: true })).toEqual({
      ok: false,
    });
    expect(rpc).not.toHaveBeenCalledWith("set_my_notification_preferences", expect.anything());
    rpc.mockImplementation(async (nom: string) =>
      nom === "my_notification_preferences"
        ? { data: [actuelles], error: null }
        : { data: null, error: { code: "42501", message: "refus" } },
    );
    expect(await changerAvertissementDirect({ churchId: EGLISE, live: true })).toEqual({
      ok: false,
    });
  });
});
