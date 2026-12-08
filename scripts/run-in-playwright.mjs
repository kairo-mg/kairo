#!/usr/bin/env node
// Lance un script dans l'image Docker officielle de Playwright, pour que les captures soient produites
// par le MÊME système sur chaque poste et dans la CI : le rendu des polices diffère entre WSL, macOS et Linux.
//
//   node scripts/run-in-playwright.mjs <none|host> <script> [arguments...]
//
// - « none » : aucun accès réseau (captures de la planche : tout est local, rien ne sort) ;
// - « host » : un accès à la machine hôte, pour joindre l'application lancée sur localhost (capture-app).
//   Avec Docker Desktop, « --network host » désigne la machine virtuelle de Docker, PAS votre poste : on passe
//   donc par host.docker.internal, et capture-app fait pointer localhost et *.localhost vers lui.
// L'image porte le MÊME numéro de version que @playwright/test : sinon Playwright ne trouve pas son navigateur.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const [reseau, script, ...arguments_] = process.argv.slice(2);

if (!["none", "host"].includes(reseau) || !script) {
  console.error("Usage : node scripts/run-in-playwright.mjs <none|host> <script> [arguments...]");
  process.exit(2);
}

const version = JSON.parse(
  readFileSync(join(racine, "node_modules/@playwright/test/package.json"), "utf8"),
).version;
const exacte = JSON.parse(readFileSync(join(racine, "package.json"), "utf8")).devDependencies[
  "@playwright/test"
];
if (version !== exacte) {
  console.error(
    `@playwright/test doit être en version exacte : installé ${version}, package.json ${exacte}`,
  );
  process.exit(1);
}

const image = `mcr.microsoft.com/playwright:v${version}-noble`;
const utilisateur = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;

const commande = [
  "run",
  "--rm",
  "--init",
  "--ipc=host",
  ...(reseau === "none"
    ? ["--network=none"]
    : [
        "--add-host=host.docker.internal:host-gateway",
        "-e",
        "KAIRO_PASSERELLE=host.docker.internal",
      ]),
  // La CI le pose : les tests de parcours y refusent alors de créer une capture de référence (V01-17)
  ...(process.env.CI ? ["-e", `CI=${process.env.CI}`] : []),
  // La clé PUBLIQUE de la base locale (V02-11 : un test appelle l'API comme le ferait un voleur de mot de passe).
  // Jamais la clé secrète : elle ne passe pas dans le conteneur.
  ...(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ? [
        "-e",
        `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}`,
      ]
    : []),
  // Les fichiers créés appartiennent à la personne qui lance la commande, pas à root
  "--user",
  utilisateur,
  "-e",
  "HOME=/tmp",
  "-v",
  `${racine}:/work`,
  "-w",
  "/work",
  image,
  "node",
  script,
  ...arguments_,
];

const resultat = spawnSync("docker", commande, { stdio: "inherit" });
process.exit(resultat.status ?? 1);
