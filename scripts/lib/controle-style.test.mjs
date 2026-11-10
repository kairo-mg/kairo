import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { controlerFichier, valeursArbitraires } from "./controle-style.mjs";

const racine = join(dirname(fileURLToPath(import.meta.url)), "../..");
const regles = (code, chemin = "apps/web/app/page.tsx") =>
  controlerFichier(chemin, code).map((i) => i.regle);

describe("valeurs arbitraires", () => {
  it.each([
    "w-[13px]",
    "text-[0.8rem]",
    "rounded-[min(var(--radius-md),10px)]",
    "hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
    "-mt-[3px]",
    "grid-cols-[1fr_2fr]",
  ])("refuse la valeur %s", (classe) => {
    expect(valeursArbitraires(`className="flex ${classe} p-2"`)).toHaveLength(1);
  });

  it("refuse une propriété arbitraire [mask-type:alpha]", () => {
    expect(valeursArbitraires(`className="[mask-type:alpha] flex"`)).toHaveLength(1);
  });

  it.each([
    "has-data-[icon=inline-end]:pr-2",
    "in-data-[slot=button-group]:rounded-lg",
    "[&_svg]:pointer-events-none",
    "[&_svg:not([class*='size-'])]:size-4",
    "aria-[haspopup]:translate-y-px",
    "group-data-[state=open]:rotate-180",
  ])("accepte le sélecteur de variante %s", (classe) => {
    expect(valeursArbitraires(`className="flex ${classe}"`)).toHaveLength(0);
  });

  it("ne confond pas un tableau ou un index de TypeScript avec une valeur", () => {
    expect(
      valeursArbitraires("const a = [1, 2]; const b = x[0]; type T = Array<[string]>"),
    ).toEqual([]);
  });

  it("rapporte le jeton en entier, même avec des crochets imbriqués", () => {
    expect(valeursArbitraires(`"p-2 w-[calc(100%-var(--x[1]))] flex"`)).toEqual([
      "w-[calc(100%-var(--x[1]))]",
    ]);
  });
});

describe("hexadécimaux", () => {
  it.each(["#fff", "#006C69", "#006c6980", "#FFFFFF"])("refuse %s", (hexa) => {
    expect(regles(`const c = "${hexa}";`)).toContain("hexadecimal");
  });

  it("ne confond pas une ancre ou un mot avec une couleur", () => {
    expect(regles(`<a href="#contenu">x</a>`)).toEqual([]);
    expect(regles(`const n = "n°#12";`)).toEqual([]);
  });

  it("ignore les commentaires, pas les adresses", () => {
    expect(regles("// la charte dit #006C69")).toEqual([]);
    expect(regles(" * #006C69")).toEqual([]);
    expect(regles("const a = 1; // #006C69")).toEqual([]);
    expect(regles(`const u = "https://x.test/#fff00";`)).toContain("hexadecimal");
  });
});

describe("style=", () => {
  it("est refusé dans un composant", () => {
    expect(regles(`<div style={{ color: theme }} />`)).toContain("style");
    expect(regles(`<html lang="fr" style={theme}>`)).toContain("style");
  });

  it("est permis dans apps/web/app/layout.tsx seulement", () => {
    const code = `<html lang="fr" style={theme}>`;
    expect(regles(code, "apps/web/app/layout.tsx")).toEqual([]);
    expect(regles(code, "apps/web/app/(neutre)/layout.tsx")).toContain("style");
    expect(regles(code, "apps/web/app/page.tsx")).toContain("style");
    expect(regles(code, "apps/console/app/layout.tsx")).toContain("style");
  });

  it("ne prend pas un nom contenant « style » pour l'attribut", () => {
    expect(regles(`<div className={cn(buttonVariants({ variant }))} data-style="x">`)).toEqual([]);
    expect(regles(`const textStyle = "a"; const x = { style: 1 };`)).toEqual([]);
  });
});

describe("texte en dur dans un attribut", () => {
  it.each([
    `<button aria-label="Fermer">`,
    `<button title='Fermer'>`,
    `<img alt="Logo de l'église" />`,
    `<input placeholder="Votre nom" />`,
    `<input placeholder={"Votre nom"} />`,
    "<input placeholder={`Votre nom`} />",
  ])("refuse %s", (code) => {
    expect(regles(code)).toContain("texte-en-dur");
  });

  it.each([
    `<button aria-label={t("fermer")}>`,
    `<img alt="" />`,
    `<input placeholder={t("nom")} />`,
    "<button title={`${nom}`}>",
    `<a href="/fr" className="x">`,
  ])("accepte %s", (code) => {
    expect(regles(code)).toEqual([]);
  });
});

describe("les vrais fichiers du dépôt", () => {
  it("le bouton partagé et le layout respectent les règles", () => {
    for (const chemin of ["packages/ui/src/components/button.tsx", "apps/web/app/layout.tsx"]) {
      expect(controlerFichier(chemin, readFileSync(join(racine, chemin), "utf8"))).toEqual([]);
    }
  });
});

describe("rapport", () => {
  it("donne le fichier, la ligne et la règle", () => {
    expect(controlerFichier("a.tsx", `ok\n<div className="w-[13px]" />`)).toEqual([
      { chemin: "a.tsx", ligne: 2, regle: "valeur-arbitraire", extrait: "w-[13px]" },
    ]);
  });
});
