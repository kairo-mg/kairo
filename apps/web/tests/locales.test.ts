import { localeSchema } from "@kairo/core";
import { LOCALES } from "@kairo/i18n";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Les langues sont écrites à TROIS endroits : la base (contraintes SQL), Zod (core) et packages/i18n (LOCALES).
// Si l'une des trois change sans les autres, la base refuserait une langue que le code accepte, ou l'inverse.
// Ce test échoue dès qu'elles divergent.
const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DOSSIER_MIGRATIONS = join(RACINE, "supabase", "migrations");

const migrationPlanDeControle = () => {
  const fichier = readdirSync(DOSSIER_MIGRATIONS).find((nom) => nom.endsWith("_control_plane.sql"));
  if (!fichier) throw new Error("Migration du plan de contrôle introuvable");
  return readFileSync(join(DOSSIER_MIGRATIONS, fichier), "utf8");
};

describe("les listes de langues concordent", () => {
  const attendu = `(${LOCALES.map((langue) => `'${langue}'`).join(", ")})`;

  it("Zod (core) accepte exactement les langues de packages/i18n", () => {
    expect([...localeSchema.options]).toEqual([...LOCALES]);
  });

  it("la base : communities.default_locale n'accepte que ces langues", () => {
    expect(migrationPlanDeControle()).toContain(`check (default_locale in ${attendu})`);
  });

  it("la base : churches.locale n'accepte que ces langues", () => {
    expect(migrationPlanDeControle()).toContain(`check (locale in ${attendu})`);
  });
});
