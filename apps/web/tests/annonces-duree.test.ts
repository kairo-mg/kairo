import { readFileSync } from "node:fs";
import { DUREE_SUCCES_MS } from "@kairo/ui/components/annonces";
import { describe, expect, it } from "vitest";

// Le fil du bandeau de confirmation se vide en CSS ; le message, lui, se ferme par une minuterie : la même durée
describe("le fil du temps restant", () => {
  it("se vide exactement pendant la durée du message", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const secondes = /animation: annonce-duree (\d+(?:\.\d+)?)s linear/.exec(css)?.[1];
    expect(Number(secondes) * 1000).toBe(DUREE_SUCCES_MS);
  });
});
