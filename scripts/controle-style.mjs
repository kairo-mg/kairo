#!/usr/bin/env node
// Contrôle des règles 10 et 14 dans les composants (voir scripts/lib/controle-style.mjs).
//   pnpm controle:style
// Parcourt les fichiers .tsx de apps/* et packages/ui (hors tests et dossiers générés). Code de sortie 1 s'il y a
// une infraction : la CI échoue.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { controlerFichier } from "./lib/controle-style.mjs";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const IGNORES = new Set([
  "node_modules",
  ".next",
  ".turbo",
  "dist",
  "coverage",
  "tests",
  "test-results",
]);

function* fichiers(dossier) {
  for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    if (IGNORES.has(entree.name)) continue;
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) yield* fichiers(chemin);
    else if (entree.name.endsWith(".tsx") && !entree.name.endsWith(".test.tsx")) yield chemin;
  }
}

const racines = [];
for (const base of ["apps", "packages"]) {
  for (const entree of readdirSync(join(racine, base), { withFileTypes: true })) {
    if (entree.isDirectory() && (base === "apps" || entree.name === "ui")) {
      racines.push(join(racine, base, entree.name));
    }
  }
}

const infractions = [];
let nombre = 0;
for (const dossier of racines) {
  for (const fichier of fichiers(dossier)) {
    nombre++;
    const chemin = relative(racine, fichier).split(sep).join("/");
    infractions.push(...controlerFichier(chemin, readFileSync(fichier, "utf8")));
  }
}

for (const i of infractions) console.error(`${i.chemin}:${i.ligne}  [${i.regle}]  ${i.extrait}`);
if (infractions.length > 0) {
  console.error(
    `\n${infractions.length} infraction(s) aux règles 10 et 14 (CLAUDE.md). Utilisez un rôle du thème, l'échelle de Tailwind ou next-intl.`,
  );
  process.exit(1);
}
console.log(`Règles 10 et 14 : ${nombre} fichiers .tsx contrôlés, aucune infraction.`);
