import { describe, expect, it } from "vitest";
import { enregistrerSchema, prochaineEtape, profilSchema, suppressionCompteSchema } from "./moi";

const base = { statut: "assembly", aUneTribu: true, departements: 0, exigences: [], faites: [] };

describe("la prochaine étape (V06-22)", () => {
  it("d'abord l'étape exigée par l'église qui manque", () => {
    expect(
      prochaineEtape({ ...base, exigences: ["integration", "baptism"], faites: ["integration"] }),
    ).toBe("baptism");
    expect(
      prochaineEtape({ ...base, statut: "newcomer", exigences: ["tribe"], aUneTribu: false }),
    ).toBe("tribe");
  });
  it("puis une tribu, puis un département", () => {
    expect(prochaineEtape({ ...base, aUneTribu: false })).toBe("tribe");
    expect(prochaineEtape(base)).toBe("department");
    expect(prochaineEtape({ ...base, departements: 2 })).toBeNull();
  });
  it("un membre : seulement servir ; un visiteur ou un enfant : rien", () => {
    expect(prochaineEtape({ ...base, statut: "member", exigences: ["baptism"] })).toBe(
      "department",
    );
    expect(
      prochaineEtape({ ...base, statut: "member", aUneTribu: false, departements: 1 }),
    ).toBeNull();
    expect(prochaineEtape({ ...base, statut: "visitor" })).toBeNull();
    expect(prochaineEtape({ ...base, statut: "child" })).toBeNull();
  });
});

describe("la fiche modifiable (V06-25)", () => {
  const fiche = {
    firstName: " Grâce ",
    lastName: "Koffi",
    sex: "female",
    birthDate: "1990-03-14",
    phone: "+1 450 555-0142",
  };
  it("accepte une fiche complète, les champs vides deviennent null", () => {
    expect(profilSchema.parse(fiche)).toMatchObject({ firstName: "Grâce", sex: "female" });
    expect(profilSchema.parse({ ...fiche, sex: "", birthDate: "", phone: "" })).toMatchObject({
      sex: null,
      birthDate: null,
      phone: null,
    });
  });
  it("refuse un prénom vide, un sexe hors liste, une date ou un téléphone invalides", () => {
    for (const faux of [
      { firstName: "  " },
      { sex: "x" },
      { birthDate: "14/03/1990" },
      { phone: "abc" },
    ]) {
      expect(profilSchema.safeParse({ ...fiche, ...faux }).success).toBe(false);
    }
  });
});

describe("enregistrer et supprimer", () => {
  const churchId = "0c000000-0000-4000-8000-000000000003";
  it("un verset (jour 1 à 366), un message, un programme", () => {
    expect(enregistrerSchema.safeParse({ churchId, kind: "verse", verseDay: "60" }).success).toBe(
      true,
    );
    expect(enregistrerSchema.safeParse({ churchId, kind: "verse", verseDay: "367" }).success).toBe(
      false,
    );
    expect(enregistrerSchema.safeParse({ churchId, kind: "message", messageId: "x" }).success).toBe(
      false,
    );
    expect(
      enregistrerSchema.safeParse({ churchId, kind: "note", messageId: churchId }).success,
    ).toBe(false);
  });
  it("supprimer exige la case cochée et un nom", () => {
    expect(
      suppressionCompteSchema.safeParse({ comprends: "on", confirmation: "Grâce Koffi" }).success,
    ).toBe(true);
    expect(suppressionCompteSchema.safeParse({ confirmation: "Grâce Koffi" }).success).toBe(false);
    expect(suppressionCompteSchema.safeParse({ comprends: "on", confirmation: " " }).success).toBe(
      false,
    );
  });
});
