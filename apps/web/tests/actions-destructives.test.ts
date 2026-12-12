import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Bandeau de confirmation · Un bouton « Refuser » ou « Retirer » d'un formulaire de l'administration ne part jamais sur
// un seul clic : il demande « Confirmer le refus » / « Confirmer le retrait » (bouton-envoi.tsx, prop confirmation).
// Ce test lit chaque <FormulaireAdmin> et <FormulaireRole> dont le bouton est refuser ou retirer.
function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return nom.endsWith(".tsx") ? [chemin] : [];
  });
}

const formulaires = fichiers(join(__dirname, "..", "app")).flatMap((fichier) => {
  const code = readFileSync(fichier, "utf8");
  return [...code.matchAll(/<(FormulaireAdmin|FormulaireRole)\b([\s\S]*?)>/g)]
    .map((m) => m[2] ?? "")
    .filter((attributs) => /bouton=\{t\("(refuser|retirer)"\)\}/.test(attributs))
    .map((attributs) => [fichier.replace(/^.*\/app\//, "app/"), attributs] as const);
});

describe("actions destructives de l'administration", () => {
  it("il y en a (demandes, inscriptions, rôles, direct, dons, registre)", () => {
    expect(formulaires.length).toBeGreaterThanOrEqual(7);
  });
  it.each(formulaires)(
    "%s : Refuser ou Retirer demande une confirmation",
    (_fichier, attributs) => {
      expect(attributs).toMatch(/confirmation=\{\{/);
    },
  );
});
