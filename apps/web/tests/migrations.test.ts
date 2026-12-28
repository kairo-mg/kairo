import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Correctif du 28 décembre 2026 : deux migrations fusionnées le même jour portaient le même horodatage
// (20261228090000). Chacune passait seule ; ensemble, la CLI Supabase refuse la seconde (schema_migrations_pkey) et la
// CI de main est rouge. L'horodatage est la clé de la migration : il doit être unique.
const DOSSIER = join(import.meta.dirname, "..", "..", "..", "supabase", "migrations");

describe("migrations (règle 12)", () => {
  const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith(".sql"));

  it("chaque migration commence par un horodatage de 14 chiffres", () => {
    expect(fichiers.filter((f) => !/^\d{14}_[a-z0-9_]+\.sql$/.test(f))).toEqual([]);
  });

  it("deux migrations n'ont jamais le même horodatage", () => {
    const vus = new Map<string, string[]>();
    for (const f of fichiers) vus.set(f.slice(0, 14), [...(vus.get(f.slice(0, 14)) ?? []), f]);
    expect([...vus.values()].filter((noms) => noms.length > 1)).toEqual([]);
  });
});
