#!/usr/bin/env node
// Lance une commande avec l'adresse et la clé PUBLIQUE de la base locale, lues dans `supabase status`.
//   node scripts/with-supabase-env.mjs turbo run test:integration
// Les variables déjà définies (par la CI, par exemple) gardent la priorité. On n'affiche jamais une clé.
// Si la base locale ne tourne pas, la commande est lancée quand même : c'est le test qui décide de s'ignorer
// (en local) ou d'échouer (en CI).
import { spawnSync } from "node:child_process";
import { lireStatutSupabase } from "./lib/statut-supabase.mjs";

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error("Usage : node scripts/with-supabase-env.mjs <commande> [arguments]");
  process.exit(2);
}

const env = { ...process.env };
// -o json : le format est demandé explicitement (la sortie par défaut dépend du terminal)
const status = spawnSync("pnpm", ["supabase", "status", "-o", "json"], { encoding: "utf8" });

if (status.status === 0) {
  const lu = lireStatutSupabase(status.stdout);
  if ("erreur" in lu) {
    console.warn(`supabase status : ${lu.erreur}. La base locale est ignorée.`);
  } else {
    env.NEXT_PUBLIC_SUPABASE_URL ??= lu.url;
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= lu.cle;
    // Courriels de l'application en local (V02-09) : vers Mailpit, avec un expéditeur de test
    if (lu.mailpit) env.MAILPIT_API_URL ??= lu.mailpit;
    // Clé secrète de la base LOCALE seulement (activation des comptes invités, V02-10) ; jamais affichée
    if (lu.secrete) env.SUPABASE_SECRET_KEY ??= lu.secrete;
    env.EMAIL_FROM ??= "Kaïro (local) <no-reply@kairo.local>";
    // Crochet d'envoi de Supabase Auth (V02-15) : la valeur de TEST de supabase/config.toml, pour la base locale seulement
    env.SEND_EMAIL_HOOK_SECRET ??= "v1,whsec_a2Fpcm8tbG9jYWwtc2VuZC1lbWFpbC1ob29rLTAwMDE=";
    // QR tournant (V03-01) : une clé de TEST, connue de tous, pour la base locale et les tests seulement
    env.QR_SIGNING_SECRET ??= "kairo-local-qr-secret-de-test-0123456789";
    // Notifications Web Push (V06-18) : une paire VAPID de TEST, connue de tous, et le secret de TEST de la file
    env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ??=
      "BN1-amrD1dY4xcMPrbvls6WaEy2pji2T93oXHCC56MuJ8Ub2DBGWD84gyQIXc76MaQlXglCy7ssOkAH16sdfOJQ";
    env.VAPID_PRIVATE_KEY ??= "V_jWJ-Ilf5-fNUVKlT0BzNq-DtfAdhP9xkILKthMd-Y";
    env.VAPID_SUBJECT ??= "mailto:test@kairo.local";
    env.PUSH_QUEUE_SECRET ??= "kairo-local-push-secret-de-test-0123456789";
  }
} else {
  console.warn(
    `supabase status a échoué (code ${status.status}). Supabase ne tourne peut-être pas (pnpm supabase start) : les tests d'intégration seront ignorés hors CI.`,
  );
}

const run = spawnSync(command, args, { stdio: "inherit", env });
process.exit(run.status ?? 1);
