import { describe, expect, it } from "vitest";
import { etapeMontrable, type EtapeVisite } from "./visite-guidee";

// Visite guidée · Les étapes dont le bouton n'est pas à l'écran (rôle, module, petit écran) sont sautées, dans les deux
// sens ; une étape sans cible (bienvenue, fin) se montre toujours.
const ETAPES: EtapeVisite[] = [
  { cible: null, titre: "Bienvenue", texte: "" },
  { cible: "#absent", titre: "Absent", texte: "" },
  { cible: "#present", titre: "Présent", texte: "" },
  { cible: "#absent2", titre: "Absent 2", texte: "" },
  { cible: null, titre: "Fin", texte: "" },
];
const visible = (s: string) => s === "#present";

describe("etapeMontrable", () => {
  it("saute en avant les étapes dont le bouton manque", () => {
    expect(etapeMontrable(ETAPES, 1, 1, visible)).toBe(2);
    expect(etapeMontrable(ETAPES, 3, 1, visible)).toBe(4);
  });

  it("saute en arrière de la même façon", () => {
    expect(etapeMontrable(ETAPES, 3, -1, visible)).toBe(2);
    expect(etapeMontrable(ETAPES, 1, -1, visible)).toBe(0);
  });

  it("rend null au-delà des bornes ou s'il ne reste rien à montrer", () => {
    expect(etapeMontrable(ETAPES, 5, 1, visible)).toBeNull();
    expect(etapeMontrable(ETAPES, -1, -1, visible)).toBeNull();
    expect(etapeMontrable(ETAPES.slice(1, 2), 0, 1, visible)).toBeNull();
  });
});
