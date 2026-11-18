// Envoi d'un courriel par l'application (V02-09 : invitations). Sans dépendance : une requête HTTP.
//   - RESEND_API_KEY présent : Resend (préproduction, production ; décision 6). EMAIL_FROM est l'expéditeur.
//   - Sinon, MAILPIT_API_URL présent ET local (127.0.0.1, localhost) : Mailpit, le serveur de courriels de test de
//     Supabase local. Jamais une adresse distante : un courriel réel ne part jamais vers un serveur de test.
//   - Sinon : erreur de configuration (jamais d'envoi « silencieusement perdu »).
// Le crochet d'envoi de Supabase Auth et les gabarits par communauté arrivent avec V02-15.
// SERVEUR SEULEMENT : RESEND_API_KEY est un secret (règle 3).

export type Courriel = { to: string; subject: string; html: string; text: string };
type Env = Record<string, string | undefined>;
type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number }>;

export class EmailError extends Error {
  readonly code: "config" | "envoi";
  constructor(code: EmailError["code"], message: string) {
    super(message);
    this.name = "EmailError";
    this.code = code;
  }
}

function estLocale(adresse: string): boolean {
  try {
    const { hostname, protocol } = new URL(adresse);
    return (
      (protocol === "http:" || protocol === "https:") &&
      (hostname === "127.0.0.1" || hostname === "localhost")
    );
  } catch {
    return false;
  }
}

export async function sendEmail(
  courriel: Courriel,
  env: Env = process.env,
  envoyer: Fetch = (url, init) => fetch(url, init),
): Promise<void> {
  const expediteur = env.EMAIL_FROM;
  if (!expediteur)
    throw new EmailError("config", "Configuration invalide : EMAIL_FROM est manquante");

  let reponse: { ok: boolean; status: number };
  if (env.RESEND_API_KEY) {
    reponse = await envoyer("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: expediteur,
        to: [courriel.to],
        subject: courriel.subject,
        html: courriel.html,
        text: courriel.text,
      }),
    });
  } else if (env.MAILPIT_API_URL) {
    if (!estLocale(env.MAILPIT_API_URL)) {
      throw new EmailError(
        "config",
        "Configuration invalide : MAILPIT_API_URL doit être une adresse locale",
      );
    }
    reponse = await envoyer(`${env.MAILPIT_API_URL.replace(/\/+$/, "")}/api/v1/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Email: expediteur },
        To: [{ Email: courriel.to }],
        Subject: courriel.subject,
        HTML: courriel.html,
        Text: courriel.text,
      }),
    });
  } else {
    throw new EmailError(
      "config",
      "Configuration invalide : ni RESEND_API_KEY, ni MAILPIT_API_URL",
    );
  }
  // Le code HTTP seulement, jamais le destinataire ni le contenu
  if (!reponse.ok) throw new EmailError("envoi", `Envoi refusé (HTTP ${reponse.status})`);
}

// Échapper un texte inséré dans le HTML d'un courriel (un nom saisi ne doit jamais devenir du HTML)
export function echapperHtml(texte: string): string {
  return texte
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
