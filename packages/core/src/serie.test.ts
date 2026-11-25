import { describe, expect, it } from "vitest";
import {
  etiquetteSemaine,
  initiales,
  messageSerie,
  pauseSerieSchema,
  retourMaximal,
} from "./serie";

describe("la série de présences (V06-21)", () => {
  it("le message n'est jamais culpabilisant", () => {
    expect(messageSerie({ actuelle: 0, allumee: false, deRetour: false })).toBe("commencer");
    expect(messageSerie({ actuelle: 3, allumee: false, deRetour: false })).toBe("prolonger");
    expect(messageSerie({ actuelle: 4, allumee: true, deRetour: false })).toBe("allumee");
    expect(messageSerie({ actuelle: 1, allumee: true, deRetour: true })).toBe("deRetour");
  });
  it("les dates sous les 12 cases : 1re, 5e, 9e et 12e", () => {
    expect(Array.from({ length: 12 }, (_, i) => i).filter((i) => etiquetteSemaine(i, 12))).toEqual([
      0, 4, 8, 11,
    ]);
  });
  it("la pause : une date valide et une église", () => {
    const churchId = "0c000000-0000-4000-8000-000000000003";
    expect(pauseSerieSchema.safeParse({ churchId, jusquau: "2026-12-20" }).success).toBe(true);
    expect(pauseSerieSchema.safeParse({ churchId, jusquau: "2026-02-30" }).success).toBe(false);
    expect(pauseSerieSchema.safeParse({ churchId, jusquau: "demain" }).success).toBe(false);
    expect(pauseSerieSchema.safeParse({ churchId: "x", jusquau: "2026-12-20" }).success).toBe(
      false,
    );
  });
  it("la dernière date de retour permise, aujourd'hui compris", () => {
    expect(retourMaximal("2026-11-24", 4)).toBe("2026-12-21");
    expect(retourMaximal("2026-12-30", 2)).toBe("2027-01-12");
  });
});

describe("la carte de membre (V06-20)", () => {
  it("les initiales, accents et prénoms composés compris", () => {
    expect(initiales("Grâce", "Koffi")).toBe("GK");
    expect(initiales("élodie", "Ébène")).toBe("ÉÉ");
    expect(initiales("Marie-Emmanuelle", " N'Guessan")).toBe("MN");
  });
});
