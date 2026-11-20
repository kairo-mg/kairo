// Mailpit, le serveur de courriels de test de Supabase local : lire le courriel de connexion reçu par une adresse.
export const MAILPIT = "http://127.0.0.1:54324/api/v1";
export type Message = { ID: string; Created: string; Subject: string; To: { Address: string }[] };

// Le dernier courriel reçu par une adresse APRÈS un instant donné (on attend qu'il arrive, 15 s au plus)
export async function dernierCourriel(
  adresse: string,
  depuis: number,
): Promise<{ code: string; lien: string; sujet: string } | null> {
  for (let essai = 0; essai < 30; essai++) {
    const liste = (await (await fetch(`${MAILPIT}/messages`)).json()) as { messages: Message[] };
    // Tous les courriels reçus par cette adresse depuis la demande : d'autres tests lui en envoient en parallèle (les
    // avis de rôle de V02-14, par exemple) ; seul celui qui contient un code et un lien de connexion compte
    const messages = liste.messages.filter(
      (m) => m.To.some((d) => d.Address === adresse) && Date.parse(m.Created) >= depuis - 1000,
    );
    for (const message of messages) {
      const detail = (await (await fetch(`${MAILPIT}/message/${message.ID}`)).json()) as {
        Text: string;
      };
      const code = /\b(\d{6})\b/.exec(detail.Text)?.[1];
      const lien = /(http:\/\/[^\s)]+\/auth\/confirmer\?[^\s)]+)/.exec(detail.Text)?.[1];
      if (code && lien) return { code, lien, sujet: message.Subject };
    }
    await new Promise((resoudre) => setTimeout(resoudre, 500));
  }
  return null;
}
