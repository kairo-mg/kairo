import { describe, expect, it } from "vitest";
import { sendEmailHookSchema, verifyHookSignature } from "./send-email-hook";

// V02-15 · Vérifier la signature du crochet d'envoi (Standard Webhooks) et lire ce que Supabase Auth envoie.
// Signé ici comme le fait Supabase, avec Web Crypto (ce paquet n'a pas les types de Node ni du DOM).
const g = globalThis as unknown as {
  crypto: {
    subtle: {
      importKey(f: "raw", k: Uint8Array, a: object, e: false, u: ["sign"]): Promise<unknown>;
      sign(a: "HMAC", k: unknown, d: Uint8Array): Promise<ArrayBuffer>;
    };
  };
  btoa(t: string): string;
  TextEncoder: new () => { encode(t: string): Uint8Array };
};
const enOctets = (texte: string) => new g.TextEncoder().encode(texte);
const enBase64 = (octets: Uint8Array) => g.btoa(String.fromCharCode(...octets));

const CLE = enOctets("cle-de-test-du-crochet-0123456789");
const SECRET = `v1,whsec_${enBase64(CLE)}`;
const ID = "msg_2abc";
const MAINTENANT = 1_795_000_000;
const CORPS = '{"user":{"email":"fidele@test.local"}}';

async function signer(id: string, horodatage: number, corps: string, cle = CLE) {
  const k = await g.crypto.subtle.importKey("raw", cle, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const signe = await g.crypto.subtle.sign("HMAC", k, enOctets(`${id}.${horodatage}.${corps}`));
  return `v1,${enBase64(new Uint8Array(signe))}`;
}
const appel = async (surcharge: Partial<Parameters<typeof verifyHookSignature>[0]> = {}) =>
  verifyHookSignature({
    secret: SECRET,
    id: ID,
    timestamp: String(MAINTENANT),
    signature: await signer(ID, MAINTENANT, CORPS),
    body: CORPS,
    nowSeconds: MAINTENANT,
    ...surcharge,
  });

describe("verifyHookSignature", () => {
  it("la bonne signature : acceptée", async () => {
    expect(await appel()).toBe(true);
  });

  it("plusieurs signatures (rotation du secret) : une seule bonne suffit", async () => {
    expect(await appel({ signature: `v1,ZmF1c3Nl ${await signer(ID, MAINTENANT, CORPS)}` })).toBe(
      true,
    );
  });

  it.each([
    ["un corps modifié", { body: CORPS.replace("fidele", "pirate") }],
    ["un autre secret", { secret: `v1,whsec_${enBase64(enOctets("un-autre-secret"))}` }],
    ["un autre identifiant d'appel", { id: "msg_autre" }],
    ["sans signature", { signature: null }],
    ["sans identifiant", { id: null }],
    ["une signature d'une autre version", { signature: "v2,abc" }],
    ["un horodatage illisible", { timestamp: "demain" }],
  ])("%s : refusé", async (_cas, surcharge) => {
    expect(await appel(surcharge)).toBe(false);
  });

  it("un appel de plus de 5 minutes (rejoué) ou dans le futur : refusé", async () => {
    const vieux = MAINTENANT - 301;
    expect(
      await appel({ timestamp: String(vieux), signature: await signer(ID, vieux, CORPS) }),
    ).toBe(false);
    const futur = MAINTENANT + 301;
    expect(
      await appel({ timestamp: String(futur), signature: await signer(ID, futur, CORPS) }),
    ).toBe(false);
  });
});

describe("sendEmailHookSchema", () => {
  const valide = {
    user: { email: "fidele@test.local", id: "x" },
    email_data: {
      token: "123456",
      token_hash: "pkce_abc123",
      redirect_to: "http://vdh.localhost:3000/auth/confirmer",
      email_action_type: "magiclink",
      site_url: "http://vdh.localhost:3000",
    },
  };
  it("le contenu attendu : accepté, réduit à ce qui sert", () => {
    const lu = sendEmailHookSchema.parse(valide);
    expect(lu.email_data).not.toHaveProperty("site_url");
  });
  it("un code qui n'a pas 6 chiffres, ou un jeton qui pourrait casser le lien : refusé", () => {
    expect(
      sendEmailHookSchema.safeParse({
        ...valide,
        email_data: { ...valide.email_data, token: "12a" },
      }).success,
    ).toBe(false);
    expect(
      sendEmailHookSchema.safeParse({
        ...valide,
        email_data: { ...valide.email_data, token_hash: 'abc"><script>' },
      }).success,
    ).toBe(false);
  });
});
