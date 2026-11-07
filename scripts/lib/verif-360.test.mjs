import { describe, expect, it } from "vitest";
import { juger } from "./verif-360.mjs";

const propre = {
  largeurFenetre: 360,
  largeurDefilement: 360,
  elements: [
    {
      nom: "Se connecter",
      balise: "button",
      gauche: 16,
      droite: 344,
      coupeParConteneur: false,
      texteCoupe: false,
    },
  ],
};

describe("juger (vérification à 360 px)", () => {
  it("un écran qui tient : aucun problème", () => {
    expect(juger(propre)).toEqual([]);
  });

  it("signale un débordement horizontal de la page", () => {
    const problemes = juger({ ...propre, largeurDefilement: 402 });
    expect(problemes).toHaveLength(1);
    expect(problemes[0]).toContain("Débordement horizontal");
  });

  it("tolère un pixel d'écart d'arrondi", () => {
    expect(juger({ ...propre, largeurDefilement: 361 })).toEqual([]);
  });

  it("signale un bouton qui sort de l'écran à droite", () => {
    const e = {
      nom: "Continuer",
      balise: "button",
      gauche: 200,
      droite: 402,
      coupeParConteneur: false,
      texteCoupe: false,
    };
    expect(juger({ ...propre, elements: [e] }).join("\n")).toContain(
      "« Continuer » (button) sort de l'écran",
    );
  });

  it("signale un bouton qui sort de l'écran à gauche", () => {
    const e = {
      nom: "Retour",
      balise: "a",
      gauche: -20,
      droite: 60,
      coupeParConteneur: false,
      texteCoupe: false,
    };
    expect(juger({ ...propre, elements: [e] })).toHaveLength(1);
  });

  it("signale un bouton coupé par son conteneur", () => {
    const e = {
      nom: "Valider",
      balise: "button",
      gauche: 16,
      droite: 340,
      coupeParConteneur: true,
      texteCoupe: false,
    };
    expect(juger({ ...propre, elements: [e] }).join("\n")).toContain("coupé par son conteneur");
  });

  it("signale un texte de bouton tronqué", () => {
    const e = {
      nom: "Ajouter au calendrier",
      balise: "button",
      gauche: 16,
      droite: 200,
      coupeParConteneur: false,
      texteCoupe: true,
    };
    expect(juger({ ...propre, elements: [e] }).join("\n")).toContain("tronqué");
  });

  it("refuse une mesure faite à la mauvaise largeur", () => {
    expect(juger({ ...propre, largeurFenetre: 402, largeurDefilement: 402 }).join("\n")).toContain(
      "la mesure est fausse",
    );
  });

  it("cumule les problèmes", () => {
    const e = {
      nom: "Valider",
      balise: "button",
      gauche: 300,
      droite: 420,
      coupeParConteneur: true,
      texteCoupe: true,
    };
    expect(
      juger({ ...propre, largeurDefilement: 420, elements: [e] }).length,
    ).toBeGreaterThanOrEqual(3);
  });
});
