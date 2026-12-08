import { describe, expect, it } from "vitest";
import {
  ficheEditionSchema,
  foyerEnfantSchema,
  foyerRetraitSchema,
  personneFoyerSchema,
} from "./fiche-edition";

const ID = "ae000000-0000-4000-8000-000000000009";
const ID2 = "ae000002-0000-4000-8000-000000000001";

describe("ficheEditionSchema", () => {
  it("accepte une correction de l'accueil : nom, téléphone, courriel ; sexe et naissance ignorés", () => {
    const lu = ficheEditionSchema.parse({
      membershipId: ID,
      firstName: "  Marie ",
      lastName: "Fictive",
      phone: "450 555-0100",
      email: " Marie@Exemple.TEST ",
      sex: "female",
      birthDate: "1990-01-01",
    });
    expect(lu).toMatchObject({
      firstName: "Marie",
      email: "marie@exemple.test",
      prive: false,
      sex: null,
      birthDate: null,
    });
  });

  it("le pasteur envoie aussi le sexe et la date de naissance (champs vides : effacés)", () => {
    expect(
      ficheEditionSchema.parse({
        membershipId: ID,
        firstName: "Marie",
        lastName: "Fictive",
        phone: "",
        email: "",
        prive: "oui",
        sex: "female",
        birthDate: "",
      }),
    ).toMatchObject({ prive: true, sex: "female", birthDate: null, phone: null, email: null });
  });

  it("refuse un nom vide, un courriel ou un téléphone invalides, une date mal formée", () => {
    const base = { membershipId: ID, firstName: "A", lastName: "B", phone: "", email: "" };
    expect(ficheEditionSchema.safeParse({ ...base, firstName: "   " }).success).toBe(false);
    expect(ficheEditionSchema.safeParse({ ...base, email: "pas-un-courriel" }).success).toBe(false);
    expect(ficheEditionSchema.safeParse({ ...base, phone: "abc" }).success).toBe(false);
    expect(
      ficheEditionSchema.safeParse({ ...base, prive: "oui", birthDate: "31/12/1990" }).success,
    ).toBe(false);
    expect(ficheEditionSchema.safeParse({ ...base, membershipId: "1" }).success).toBe(false);
  });
});

describe("foyer", () => {
  it("ajouter un enfant exige l'accord du parent", () => {
    expect(
      foyerEnfantSchema.safeParse({ membershipId: ID, enfant: ID2, accord: "oui" }).success,
    ).toBe(true);
    expect(foyerEnfantSchema.safeParse({ membershipId: ID, enfant: ID2 }).success).toBe(false);
  });
  it("retirer : des identifiants seulement", () => {
    expect(foyerRetraitSchema.safeParse({ membershipId: ID, ligne: "x" }).success).toBe(false);
  });
  it("lit la réponse de la base, refuse une forme inattendue", () => {
    const reponse = {
      person: {
        first_name: "A",
        last_name: "B",
        sex: null,
        birth_date: null,
        email: null,
        phone: null,
        has_account: false,
      },
      can_edit: true,
      can_edit_private: false,
      households: [],
      candidates: [],
    };
    expect(personneFoyerSchema.safeParse(reponse).success).toBe(true);
    expect(personneFoyerSchema.safeParse({ ...reponse, can_edit: "oui" }).success).toBe(false);
  });
});
