import { describe, expect, it, vi } from "vitest";
import { EmailError, echapperHtml, sendEmail } from "../lib/email";

const COURRIEL = {
  to: "nouvelle@test.local",
  subject: "Invitation",
  html: "<p>Bonjour</p>",
  text: "Bonjour",
};
type Init = { method: string; headers: Record<string, string>; body: string };
type Envoyer = (url: string, init: Init) => Promise<{ ok: boolean; status: number }>;
const ok = () => vi.fn<Envoyer>(async () => ({ ok: true, status: 200 }));

describe("sendEmail", () => {
  it("Resend quand RESEND_API_KEY est là (préproduction, production)", async () => {
    const envoyer = ok();
    await sendEmail(
      COURRIEL,
      { EMAIL_FROM: "Kaïro <no-reply@kairo.app>", RESEND_API_KEY: "re_secret" },
      envoyer,
    );
    const [url, init] = envoyer.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_secret");
    expect(JSON.parse(init.body)).toMatchObject({
      from: "Kaïro <no-reply@kairo.app>",
      to: ["nouvelle@test.local"],
    });
  });

  it("Mailpit en local", async () => {
    const envoyer = ok();
    await sendEmail(
      COURRIEL,
      { EMAIL_FROM: "test@kairo.local", MAILPIT_API_URL: "http://127.0.0.1:54324/" },
      envoyer,
    );
    expect(envoyer.mock.calls[0]![0]).toBe("http://127.0.0.1:54324/api/v1/send");
  });

  it("Resend gagne si les deux sont configurés (jamais un vrai courriel vers Mailpit)", async () => {
    const envoyer = ok();
    await sendEmail(
      COURRIEL,
      {
        EMAIL_FROM: "x@kairo.app",
        RESEND_API_KEY: "re",
        MAILPIT_API_URL: "http://127.0.0.1:54324",
      },
      envoyer,
    );
    expect(envoyer.mock.calls[0]![0]).toBe("https://api.resend.com/emails");
  });

  it.each(["https://mailpit.example.com", "http://10.0.0.5:54324", "pas une adresse"])(
    "refuse un Mailpit distant ou invalide : %s",
    async (adresse) => {
      await expect(
        sendEmail(COURRIEL, { EMAIL_FROM: "x@kairo.local", MAILPIT_API_URL: adresse }, ok()),
      ).rejects.toThrow(EmailError);
    },
  );

  it("sans expéditeur ou sans service : erreur de configuration, aucun envoi", async () => {
    const envoyer = ok();
    await expect(sendEmail(COURRIEL, { RESEND_API_KEY: "re" }, envoyer)).rejects.toThrow(
      "EMAIL_FROM",
    );
    await expect(sendEmail(COURRIEL, { EMAIL_FROM: "x@kairo.app" }, envoyer)).rejects.toThrow(
      "ni RESEND_API_KEY",
    );
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("un refus du service est une erreur qui ne cite ni le destinataire ni la clé", async () => {
    const envoyer = vi.fn<Envoyer>(async () => ({ ok: false, status: 422 }));
    const erreur = await sendEmail(
      COURRIEL,
      { EMAIL_FROM: "x@kairo.app", RESEND_API_KEY: "re_secret" },
      envoyer,
    ).catch((e) => e);
    expect(erreur).toBeInstanceOf(EmailError);
    expect(String(erreur.message)).toContain("422");
    expect(String(erreur.message)).not.toContain("nouvelle@test.local");
    expect(String(erreur.message)).not.toContain("re_secret");
  });
});

describe("echapperHtml", () => {
  it("un nom piégé ne devient jamais du HTML", () => {
    expect(echapperHtml(`<img src=x onerror="alert('x')">&`)).toBe(
      "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;",
    );
  });
});
