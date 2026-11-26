import {
  HOOK_EMAIL_TYPES,
  routeByHost,
  sendEmailHookSchema,
  verifyHookSignature,
} from "@kairo/core";
import { NextResponse, type NextRequest } from "next/server";
import { courrielDeConnexion } from "../../../../lib/courriels/connexion";
// Lot P1 · Le cache partagé de la recherche de communauté (Vercel seulement)
import "../../../../lib/cache-partage";
import { sendEmail } from "../../../../lib/email";
import { journaliser, journaliserException } from "../../../../lib/journal";

// V02-15 · Le crochet d'envoi de Supabase Auth (« Send Email Hook ») : Supabase Auth appelle CETTE route au lieu
// d'envoyer lui-même le courriel de connexion ; l'application l'envoie aux couleurs de la communauté (Resend, ou Mailpit
// en local).
//
// Garde-fous :
//   - la SIGNATURE est vérifiée avant de lire quoi que ce soit (secret SEND_EMAIL_HOOK_SECRET, partagé avec Supabase) ;
//     sans secret configuré, tout est refusé (fermé par défaut) ;
//   - seuls les courriels de connexion (magiclink, email) : les autres types sont refusés et journalisés ;
//   - la communauté vient de l'adresse de RETOUR du lien (celle que l'application a donnée, /auth/confirmer), lue par
//     routeByHost comme le proxy ; inconnue : courriel neutre, sans lien ;
//   - jamais de courriel, de code ni de jeton dans le journal.
// Cette route n'est pas servie par le proxy (proxy.ts) : Supabase Auth l'appelle depuis son serveur, à une adresse qui
// n'est celle d'aucune communauté.
// Réponse attendue par Supabase : 200 et un objet vide ; sinon { error: { http_code, message } }.
function refus(statut: number, raison: string) {
  journaliser("crochet_courriel.refuse", raison);
  return NextResponse.json({ error: { http_code: statut, message: raison } }, { status: statut });
}

export async function POST(request: NextRequest) {
  const secret = process.env.SEND_EMAIL_HOOK_SECRET;
  if (!secret) return refus(500, "secret_absent");

  const corps = await request.text();
  const signee = await verifyHookSignature({
    secret,
    id: request.headers.get("webhook-id"),
    timestamp: request.headers.get("webhook-timestamp"),
    signature: request.headers.get("webhook-signature"),
    body: corps,
  });
  if (!signee) return refus(401, "signature");

  let brut: unknown;
  try {
    brut = JSON.parse(corps);
  } catch {
    return refus(400, "json");
  }
  const lu = sendEmailHookSchema.safeParse(brut);
  if (!lu.success) return refus(400, "contenu");
  const { user, email_data: donnees } = lu.data;
  if (!(HOOK_EMAIL_TYPES as readonly string[]).includes(donnees.email_action_type)) {
    return refus(400, `type_${donnees.email_action_type.slice(0, 30)}`);
  }

  // La communauté, d'après l'adresse de retour ; le lien seulement vers /auth/confirmer de cette adresse
  let retour: URL | null = null;
  try {
    retour = new URL(donnees.redirect_to);
  } catch {
    retour = null;
  }
  const decision = retour ? await routeByHost(retour.host, process.env) : null;
  const communaute = decision?.kind === "serve" ? decision.community : null;
  const lien =
    communaute && retour && retour.pathname === "/auth/confirmer"
      ? `${retour.origin}/auth/confirmer?token_hash=${encodeURIComponent(donnees.token_hash)}&type=email`
      : null;

  try {
    const courriel = await courrielDeConnexion({ communaute, code: donnees.token, lien });
    await sendEmail({ to: user.email, ...courriel });
  } catch (erreur) {
    journaliserException("crochet_courriel.envoi", erreur, "sendEmail");
    return NextResponse.json({ error: { http_code: 500, message: "envoi" } }, { status: 500 });
  }
  return NextResponse.json({});
}
