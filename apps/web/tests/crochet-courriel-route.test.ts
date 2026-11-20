import { createHmac } from "node:crypto";
import type * as Core from "@kairo/core";
import type * as EmailModule from "../lib/email";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-15 · Le crochet d'envoi de Supabase Auth : signature vérifiée AVANT tout, seuls les courriels de connexion, la
// communauté d'après l'adresse de retour, un lien seulement vers /auth/confirmer, rien de personnel dans le journal.
const { routeByHost, sendEmail } = vi.hoisted(() => ({ routeByHost: vi.fn(), sendEmail: vi.fn() }));
vi.mock("@kairo/core", async (original) => ({ ...(await original<typeof Core>()), routeByHost }));
vi.mock("../lib/email", async (original) => ({
  ...(await original<typeof EmailModule>()),
  sendEmail,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string, valeurs?: Record<string, string>) =>
    valeurs ? `${cle} ${JSON.stringify(valeurs)}` : cle,
}));

import { POST } from "../app/api/auth/courriel/route";

const CLE = Buffer.from("cle-de-test-du-crochet-0123456789");
const SECRET = `v1,whsec_${CLE.toString("base64")}`;
const VDH = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logoPath: null,
  primaryColor: "#006C69",
  defaultLocale: "fr",
  theme: {},
  cell: "ca-central",
};

function appel(contenu: unknown, options: { signer?: boolean; secret?: Buffer } = {}) {
  const corps = JSON.stringify(contenu);
  const id = "msg_1";
  const horodatage = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", options.secret ?? CLE)
    .update(`${id}.${horodatage}.${corps}`)
    .digest("base64");
  const entetes = new Headers({ "content-type": "application/json" });
  if (options.signer !== false) {
    entetes.set("webhook-id", id);
    entetes.set("webhook-timestamp", horodatage);
    entetes.set("webhook-signature", `v1,${signature}`);
  }
  return new NextRequest("http://host.docker.internal:3000/api/auth/courriel", {
    method: "POST",
    headers: entetes,
    body: corps,
  });
}

const CONTENU = {
  user: { email: "fidele@test.local" },
  email_data: {
    token: "123456",
    token_hash: "pkce_abc123",
    redirect_to: "http://vdh.localhost:3000/auth/confirmer",
    email_action_type: "magiclink",
    site_url: "http://vdh.localhost:3000",
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("SEND_EMAIL_HOOK_SECRET", SECRET);
  routeByHost.mockResolvedValue({ kind: "serve", community: VDH });
  sendEmail.mockResolvedValue(undefined);
});

describe("POST /api/auth/courriel", () => {
  it("signé, connexion : le courriel part aux couleurs de la communauté, avec le code et le lien", async () => {
    const reponse = await POST(appel(CONTENU));
    expect(reponse.status).toBe(200);
    expect(await reponse.json()).toEqual({});
    expect(routeByHost).toHaveBeenCalledWith("vdh.localhost:3000", expect.anything());
    const courriel = sendEmail.mock.calls[0]![0];
    expect(courriel.to).toBe("fidele@test.local");
    expect(courriel.subject).toBe(`sujet {"eglise":"Vases d'honneur"}`);
    expect(courriel.text).toContain("123456");
    expect(courriel.text).toContain(
      "http://vdh.localhost:3000/auth/confirmer?token_hash=pkce_abc123&type=email",
    );
    expect(courriel.html).toContain("#006C69");
  });

  it.each([
    ["sans signature", { signer: false }],
    ["signé avec un autre secret", { secret: Buffer.from("un-autre-secret") }],
  ])("%s : 401, aucun courriel", async (_cas, options) => {
    const reponse = await POST(appel(CONTENU, options));
    expect(reponse.status).toBe(401);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("sans secret configuré : tout est refusé (fermé par défaut)", async () => {
    vi.stubEnv("SEND_EMAIL_HOOK_SECRET", "");
    expect((await POST(appel(CONTENU))).status).toBe(500);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("un autre type de courriel (mot de passe oublié…) : refusé, rien n'est envoyé", async () => {
    const reponse = await POST(
      appel({ ...CONTENU, email_data: { ...CONTENU.email_data, email_action_type: "recovery" } }),
    );
    expect(reponse.status).toBe(400);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("une adresse de retour inconnue : courriel NEUTRE, sans nom ni lien", async () => {
    routeByHost.mockResolvedValue({ kind: "unknown" });
    await POST(
      appel({
        ...CONTENU,
        email_data: { ...CONTENU.email_data, redirect_to: "https://pirate.example/auth/confirmer" },
      }),
    );
    const courriel = sendEmail.mock.calls[0]![0];
    expect(courriel.subject).toBe("sujetNeutre");
    expect(courriel.text).toContain("123456");
    expect(courriel.text).not.toContain("http");
  });

  it("une adresse de retour qui n'est pas /auth/confirmer : pas de lien (le code suffit)", async () => {
    await POST(
      appel({
        ...CONTENU,
        email_data: { ...CONTENU.email_data, redirect_to: "http://vdh.localhost:3000/ailleurs" },
      }),
    );
    expect(sendEmail.mock.calls[0]![0].text).not.toContain("token_hash");
  });

  it("l'envoi échoue : 500 pour Supabase Auth, journalisé sans le courriel ni le code", async () => {
    sendEmail.mockRejectedValue(new Error("Resend indisponible pour fidele@test.local"));
    expect((await POST(appel(CONTENU))).status).toBe(500);
    const journal = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(journal).toContain("crochet_courriel.envoi");
    for (const secret of ["fidele@test.local", "123456", "pkce_abc123"])
      expect(journal).not.toContain(secret);
  });
});
