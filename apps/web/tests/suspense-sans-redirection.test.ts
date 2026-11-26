import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Lot P3 · Un composant rendu sous <Suspense> s'affiche APRÈS l'envoi de la coque, donc du code HTTP. S'il appelait
// redirect() ou notFound(), la personne recevrait une page 200 et une redirection faite par le navigateur (le défaut du
// loading.tsx du lot F). Règle : les fichiers « contenu-*.tsx » ne redirigent jamais ; les vérifications restent dans
// page.tsx, avant la coque.
function contenus(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return contenus(chemin);
    return /^contenu-.*\.tsx$/.test(nom) ? [chemin] : [];
  });
}

describe("contenus rendus sous Suspense", () => {
  const fichiers = contenus(join(__dirname, "..", "app"));
  it("il y en a (accueil, agenda, « Moi », Église, Messages, Notifications)", () => {
    expect(fichiers.length).toBeGreaterThanOrEqual(6);
  });
  it.each(fichiers)("%s ne fait ni redirect() ni notFound()", (fichier) => {
    // Les commentaires ne comptent pas : seul le code
    const code = readFileSync(fichier, "utf8")
      .replace(/\/\/.*$/gm, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toMatch(/\b(redirect|permanentRedirect|notFound)\s*\(/);
    expect(code).not.toMatch(/from "next\/navigation"/);
  });
});
