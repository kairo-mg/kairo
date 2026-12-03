import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Garde-fous sur les polices : le fichier est dans le dépôt avec sa licence, et rien dans le code de
// l'application n'appelle Google Fonts (pas de fuite d'adresse IP vers un tiers, rendu identique partout).
const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const DOSSIER_POLICE = join(RACINE, "app", "fonts", "montserrat");

// Tous les fichiers de code de l'application (on ignore ce que Next et pnpm génèrent)
function fichiersDeCode(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    if (nom === "node_modules" || nom === ".next" || nom === ".turbo") return [];
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiersDeCode(chemin);
    return /\.(ts|tsx|js|mjs|css|json)$/.test(nom) ? [chemin] : [];
  });
}

describe("polices", () => {
  it("le fichier Montserrat est dans le dépôt et c'est bien un fichier woff2", () => {
    const fichier = join(DOSSIER_POLICE, "montserrat-latin-wght-normal.woff2");
    expect(existsSync(fichier)).toBe(true);
    expect(readFileSync(fichier).subarray(0, 4).toString("latin1")).toBe("wOF2"); // signature d'un fichier woff2
  });

  // Socle de la planche (décision 31) : Source Serif 4, pour les citations bibliques
  it("le fichier Source Serif 4 est dans le dépôt, en woff2, avec sa licence", () => {
    const dossier = join(RACINE, "app", "fonts", "source-serif-4");
    const fichier = join(dossier, "source-serif-4-latin-wght-normal.woff2");
    expect(readFileSync(fichier).subarray(0, 4).toString("latin1")).toBe("wOF2");
    expect(readFileSync(join(dossier, "OFL.txt"), "utf8")).toContain(
      "SIL OPEN FONT LICENSE Version 1.1",
    );
  });

  it("sa licence (SIL Open Font License 1.1) l'accompagne", () => {
    const licence = readFileSync(join(DOSSIER_POLICE, "OFL.txt"), "utf8");
    expect(licence).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect(licence).toContain("Montserrat Project Authors");
  });

  it("aucun fichier de l'application n'appelle Google Fonts", () => {
    const interdits = [/fonts\.googleapis\.com/, /fonts\.gstatic\.com/, /next\/font\/google/];
    const fautifs = fichiersDeCode(RACINE)
      .filter((fichier) => !fichier.endsWith("fonts.test.ts"))
      .filter((fichier) => {
        const contenu = readFileSync(fichier, "utf8");
        return interdits.some((motif) => motif.test(contenu));
      })
      .map((fichier) => relative(RACINE, fichier));
    expect(fautifs).toEqual([]);
  });

  it("l'application charge la police par next/font/local", () => {
    expect(readFileSync(join(RACINE, "app", "fonts.ts"), "utf8")).toContain("next/font/local");
  });
});
