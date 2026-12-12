import { describe, expect, it } from "vitest";
import { ajouterAnnonce } from "./annonces";

// Le bandeau de confirmation : jamais plus de trois messages, et le même message deux fois de suite n'en fait qu'un
// (deux demandes acceptées d'affilée affichent un seul bandeau, remis à neuf).
const a = (id: number, texte: string) => ({ id, ton: "succes" as const, texte });

describe("ajouterAnnonce", () => {
  it("ajoute le nouveau message à la fin", () => {
    expect(ajouterAnnonce([a(1, "Un")], a(2, "Deux")).map((x) => x.id)).toEqual([1, 2]);
  });

  it("remplace un message identique au lieu de l'empiler", () => {
    const liste = ajouterAnnonce(
      [a(1, "Demande acceptée."), a(2, "Autre")],
      a(3, "Demande acceptée."),
    );
    expect(liste.map((x) => x.id)).toEqual([2, 3]);
  });

  it("garde les trois plus récents", () => {
    const liste = [a(1, "1"), a(2, "2"), a(3, "3")];
    expect(ajouterAnnonce(liste, a(4, "4")).map((x) => x.id)).toEqual([2, 3, 4]);
  });

  it("ne modifie pas la liste reçue", () => {
    const liste = [a(1, "1")];
    ajouterAnnonce(liste, a(2, "2"));
    expect(liste).toEqual([a(1, "1")]);
  });
});
