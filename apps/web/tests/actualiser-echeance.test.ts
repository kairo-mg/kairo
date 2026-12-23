import { describe, expect, it } from "vitest";
import { delaiAvantEcheance } from "../app/(fidele)/actualiser";

// Informations à jour pour tous les fidèles · Le délai avant de remettre l'écran à jour à la fin d'un programme affiché
const MAINTENANT = Date.parse("2026-12-22T22:00:00Z");

describe("delaiAvantEcheance", () => {
  it("à l'heure de fin, plus une marge de 2 s", () => {
    expect(delaiAvantEcheance("2026-12-22T22:01:00Z", MAINTENANT)).toBe(62_000);
  });

  it("sans échéance ou illisible : rien à programmer", () => {
    expect(delaiAvantEcheance(null, MAINTENANT)).toBeNull();
    expect(delaiAvantEcheance("pas une date", MAINTENANT)).toBeNull();
  });

  it("déjà passée (horloge du téléphone en avance) : la marge seule, jamais un délai négatif", () => {
    expect(delaiAvantEcheance("2026-12-22T21:00:00Z", MAINTENANT)).toBe(2_000);
  });

  it("lointaine : plafonnée à 6 h (reprogrammée au rendu suivant)", () => {
    expect(delaiAvantEcheance("2027-01-31T15:00:00Z", MAINTENANT)).toBe(6 * 60 * 60 * 1000);
  });
});
