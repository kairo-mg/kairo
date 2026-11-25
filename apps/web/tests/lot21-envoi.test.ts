import { beforeEach, describe, expect, it, vi } from "vitest";

// V06-06, V06-07 · Le compteur, l'envoi, la file des courriels et le désabonnement en un clic : entrées revalidées
// (règle 4), la base décide, la clé secrète ne sert qu'à la file, jamais une adresse ni un jeton dans le journal.
const {
  getServerSupabase,
  verifierAccesAdmin,
  createAdminClient,
  after,
  headers,
  getCurrentCommunity,
} = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  verifierAccesAdmin: vi.fn(),
  createAdminClient: vi.fn(),
  after: vi.fn(),
  headers: vi.fn(),
  getCurrentCommunity: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin }));
vi.mock("../lib/supabase/admin", () => ({ createAdminClient }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("next/server", () => ({ after }));
vi.mock("next/headers", () => ({ headers }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string, valeurs?: Record<string, string>) =>
    valeurs ? `${cle} ${JSON.stringify(valeurs)}` : cle,
}));

import {
  compterDestinataires,
  envoyerMessage,
  reprendreEnvois,
} from "../app/admin/(espace)/messages/actions";
import { POST } from "../app/api/desabonnement/route";
import { courrielAnnonce } from "../lib/courriels/annonce";
import { sendEmails } from "../lib/email";
import { traiterFileCourriels } from "../lib/messages/file-courriels";
import { CELLULE_FILE_PUSH } from "../lib/push/lancer";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const MESSAGE = "a2300000-0000-4000-8000-000000000001";
const TRIBU = "d1000000-0000-4000-8000-000000000001";
const JETON = `ae000003-0000-4000-8000-000000000001.${"a".repeat(43)}`;
const PRET = { etat: "pret" } as const;
const rpc = vi.fn();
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
  verifierAccesAdmin.mockResolvedValue({ ok: true, eglise: { id: EGLISE } });
  headers.mockResolvedValue(new Headers({ host: "vdh.localhost:3000" }));
  getCurrentCommunity.mockResolvedValue({ cell: "ca-central" });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("le compteur de destinataires (V06-06)", () => {
  it("traduit l'écran en audience et demande le compte à la base", async () => {
    rpc.mockResolvedValue({ data: [{ total: 2, by_app: 1, by_email: 1 }], error: null });
    const etat = await compterDestinataires(
      form({ groupe: "church", statut: "assembly", sexe: "female", age: "18-35" }),
    );
    expect(etat).toEqual({ etat: "compte", total: 2, parApplication: 1, parCourriel: 1 });
    expect(rpc).toHaveBeenCalledWith("message_audience_count", {
      p_church: EGLISE,
      p_audience: {
        cible: { type: "church" },
        statuts: ["assembly"],
        sexe: "female",
        age: { min: 18, max: 35 },
      },
    });
  });
  it("une tribu : sa cible et son identifiant ; « tous » n'ajoute aucun filtre", async () => {
    rpc.mockResolvedValue({ data: [{ total: 2, by_app: 2, by_email: 0 }], error: null });
    await compterDestinataires(
      form({ groupe: `tribe:${TRIBU}`, statut: "tous", sexe: "tous", age: "tous" }),
    );
    expect(rpc).toHaveBeenCalledWith("message_audience_count", {
      p_church: EGLISE,
      p_audience: { cible: { type: "tribe", id: TRIBU } },
    });
  });
  it.each([
    ["un groupe inventé", { groupe: "tous-les-fideles" }],
    ["une tranche d'âge inventée", { groupe: "church", age: "0-200" }],
    ["un statut hors de l'écran", { groupe: "church", statut: "left" }],
  ])("%s : refusé sans appeler la base", async (_cas, valeurs) => {
    expect(await compterDestinataires(form(valeurs))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("un public interdit (la base répond 42501) : « refus »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    expect(await compterDestinataires(form({ groupe: "church" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});

describe("l'envoi (V06-07)", () => {
  const saisie = {
    id: MESSAGE,
    titre: "  Rencontre (fictif) ",
    texte: "Samedi à 10 h.",
    groupe: "church",
    accueil: "oui",
  };
  it("envoie à la base, avec l'identifiant de l'écran, puis lance la file après la réponse", async () => {
    rpc.mockResolvedValue({ data: 47, error: null });
    expect(await envoyerMessage(PRET, form(saisie))).toEqual({ etat: "envoye", total: 47 });
    expect(rpc).toHaveBeenCalledWith("send_message", {
      p_id: MESSAGE,
      p_church: EGLISE,
      p_title: "Rencontre (fictif)",
      p_body: "Samedi à 10 h.",
      p_audience: { cible: { type: "church" } },
      p_show_on_home: true,
    });
    // Deux files après la réponse : les notifications poussées (V06-18) et les courriels
    expect(after).toHaveBeenCalledTimes(2);
  });
  it("la file des courriels part de la cellule de la communauté, jamais d'une région écrite en dur", async () => {
    // Une cellule fictive, distincte de celle de la file des notifications : on voit d'où vient chaque client
    getCurrentCommunity.mockResolvedValue({ cell: "cellule-de-test" });
    createAdminClient.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
    });
    rpc.mockResolvedValue({ data: 47, error: null });
    await envoyerMessage(PRET, form(saisie));
    for (const [rappel] of after.mock.calls as [() => Promise<void>][]) await rappel();
    expect(createAdminClient).toHaveBeenCalledWith("cellule-de-test");
    expect(createAdminClient).toHaveBeenCalledWith(CELLULE_FILE_PUSH);
    expect(createAdminClient).toHaveBeenCalledTimes(2);
  });
  it("un refus de la base : pas de file", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    expect(await envoyerMessage(PRET, form(saisie))).toEqual({ etat: "erreur", erreur: "refus" });
    expect(after).not.toHaveBeenCalled();
  });
  it("sans titre ou sans identifiant : refusé sans appeler la base", async () => {
    expect(await envoyerMessage(PRET, form({ ...saisie, titre: " " }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(await envoyerMessage(PRET, form({ ...saisie, id: "1" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("sans accès à l'administration : refusé", async () => {
    verifierAccesAdmin.mockResolvedValue({ ok: false, raison: "aal1" });
    expect(await envoyerMessage(PRET, form(saisie))).toEqual({ etat: "erreur", erreur: "refus" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("« reprendre les envois » : seulement un message de l'auteur avec des courriels en attente", async () => {
    rpc.mockResolvedValue({ data: [{ id: MESSAGE, emails_pending: 0 }], error: null });
    await reprendreEnvois(form({ messageId: MESSAGE }));
    expect(after).not.toHaveBeenCalled();
    await reprendreEnvois(form({ messageId: "a2300000-0000-4000-8000-0000000000ff" }));
    expect(after).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ data: [{ id: MESSAGE, emails_pending: 3 }], error: null });
    await reprendreEnvois(form({ messageId: MESSAGE }));
    // Deux files après la réponse : les notifications poussées (V06-18) et les courriels
    expect(after).toHaveBeenCalledTimes(2);
  });
});

describe("le courriel d'une annonce (LCAP)", () => {
  it("échappe ce qui vient de la base, porte le lien de désabonnement et les en-têtes en un clic", async () => {
    const c = await courrielAnnonce({
      origine: "https://vdh.example",
      email: "personne@test.local",
      prenom: "<b>Grâce</b>",
      eglise: "Vases d'honneur",
      langue: "fr",
      titre: "Repas",
      texte: "Ligne <script>x</script>\r\n\r\nDeuxième paragraphe",
      jeton: JETON,
    });
    expect(c.html).not.toContain("<script>");
    expect(c.html).not.toContain("<b>");
    // Les retours à la ligne du navigateur (\r\n) séparent bien les paragraphes
    expect(c.html).toContain("<p>Deuxième paragraphe</p>");
    expect(c.html).toContain(`https://vdh.example/desabonnement?t=${JETON}`);
    expect(c.text).toContain(`https://vdh.example/desabonnement?t=${JETON}`);
    expect(c.headers).toEqual({
      "List-Unsubscribe": `<https://vdh.example/api/desabonnement?t=${JETON}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });
});

describe("l'envoi groupé (sendEmails)", () => {
  const courriel = { to: "a@test.local", subject: "S", html: "<p>H</p>", text: "T" };
  it("Resend : une requête par lot de 100, tout ou rien", async () => {
    const envoyer = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200 })
      .mockResolvedValueOnce({ ok: false, status: 429 });
    const resultats = await sendEmails(
      Array.from({ length: 150 }, () => courriel),
      { RESEND_API_KEY: "re_test", EMAIL_FROM: "eglise@test.local" },
      envoyer,
    );
    expect(envoyer).toHaveBeenCalledTimes(2);
    expect(envoyer.mock.calls[0]?.[0]).toBe("https://api.resend.com/emails/batch");
    expect(JSON.parse(envoyer.mock.calls[0]?.[1].body as string)).toHaveLength(100);
    expect(resultats.filter(Boolean)).toHaveLength(100);
    expect(resultats.slice(100).every((r) => !r)).toBe(true);
  });
  it("Mailpit : un par un, chacun son résultat", async () => {
    const envoyer = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200 })
      .mockResolvedValueOnce({ ok: false, status: 500 });
    expect(
      await sendEmails(
        [courriel, courriel],
        { MAILPIT_API_URL: "http://127.0.0.1:54324", EMAIL_FROM: "eglise@test.local" },
        envoyer,
      ),
    ).toEqual([true, false]);
  });
});

describe("la file des courriels", () => {
  const ligne = (n: number) => ({
    recipient_id: `a2400000-0000-4000-8000-00000000000${n}`,
    email: `personne${n}@test.local`,
    first_name: "Personne",
    church_name: "Vases d'honneur",
    community_id: "0a000000-0000-4000-8000-000000000001",
    default_locale: "fr",
    title: "Repas",
    body: "Texte",
    unsubscribe_token: JETON,
  });
  it("prend les lots jusqu'à ce que la file soit vide et note chaque résultat", async () => {
    const admin = {
      rpc: vi
        .fn()
        .mockResolvedValueOnce({ data: [ligne(1), ligne(2)], error: null })
        .mockResolvedValueOnce({ data: null, error: null })
        .mockResolvedValueOnce({ data: [], error: null }),
    };
    const envoyer = vi.fn().mockResolvedValue([true, false]);
    const bilan = await traiterFileCourriels(admin as never, MESSAGE, "https://vdh.example", {
      envoyer,
    });
    expect(bilan).toEqual({ envoyes: 1, echecs: 1 });
    expect(admin.rpc).toHaveBeenNthCalledWith(1, "claim_message_emails", {
      p_message: MESSAGE,
      p_limit: 50,
    });
    expect(admin.rpc).toHaveBeenNthCalledWith(2, "finish_message_emails", {
      p_sent: [ligne(1).recipient_id],
      p_failed: [ligne(2).recipient_id],
    });
    expect(JSON.stringify(journal.mock.calls)).not.toContain("@test.local");
    expect(JSON.stringify(journal.mock.calls)).not.toContain(JETON);
  });
  it("un lot entièrement refusé : on s'arrête, la file garde les courriels pour plus tard", async () => {
    const admin = {
      rpc: vi
        .fn()
        .mockResolvedValueOnce({ data: [ligne(1)], error: null })
        .mockResolvedValue({ data: null, error: null }),
    };
    const bilan = await traiterFileCourriels(admin as never, MESSAGE, "https://vdh.example", {
      envoyer: vi.fn().mockResolvedValue([false]),
    });
    expect(bilan).toEqual({ envoyes: 0, echecs: 1 });
    expect(admin.rpc).toHaveBeenCalledTimes(2);
  });
});

describe("le désabonnement en un clic (RFC 8058)", () => {
  it("un POST avec un jeton valable : la base désabonne", async () => {
    rpc.mockResolvedValue({ data: "Vases d'honneur", error: null });
    const reponse = await POST(
      new Request(`https://vdh.example/api/desabonnement?t=${JETON}`, { method: "POST" }),
    );
    expect(reponse.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("unsubscribe_email_announcements", { p_token: JETON });
  });
  it("un jeton mal formé : 400 sans appeler la base", async () => {
    const reponse = await POST(
      new Request("https://vdh.example/api/desabonnement?t=x", { method: "POST" }),
    );
    expect(reponse.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
});
