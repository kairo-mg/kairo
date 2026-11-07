#!/usr/bin/env node
// Lance une commande avec l'adresse et la clé PUBLIQUE de la base locale, lues dans `supabase status`.
//   node scripts/with-supabase-env.mjs turbo run test:integration
// Les variables déjà définies (par la CI, par exemple) gardent la priorité. On n'affiche jamais une clé.
// Si la base locale ne tourne pas, la commande est lancée quand même : c'est le test qui décide de s'ignorer
// (en local) ou d'échouer (en CI).
import { spawnSync } from "node:child_process";

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error("Usage : node scripts/with-supabase-env.mjs <commande> [arguments]");
  process.exit(2);
}

const env = { ...process.env };
const status = spawnSync("pnpm", ["supabase", "status"], { encoding: "utf8" });

if (status.status === 0) {
  try {
    const json = JSON.parse(
      status.stdout.slice(status.stdout.indexOf("{"), status.stdout.lastIndexOf("}") + 1),
    );
    if (json.API_URL && json.PUBLISHABLE_KEY) {
      env.NEXT_PUBLIC_SUPABASE_URL ??= json.API_URL;
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= json.PUBLISHABLE_KEY;
    }
  } catch {
    console.warn("supabase status : réponse illisible, la base locale est ignorée");
  }
} else {
  console.warn(
    "Supabase ne tourne pas (pnpm supabase start) : les tests d'intégration seront ignorés hors CI.",
  );
}

const run = spawnSync(command, args, { stdio: "inherit", env });
process.exit(run.status ?? 1);
