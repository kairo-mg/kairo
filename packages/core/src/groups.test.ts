import { describe, expect, it } from "vitest";
import {
  DEPARTMENT_ICONS,
  churchSettingsSchema,
  groupCreateSchema,
  groupPresentationSchema,
  groupRenameSchema,
  iconeDuDepartement,
} from "./groups";

// V03-10, V03-14 · Les formulaires des groupes et des réglages.
const UUID = "d1000000-0000-4000-8000-000000000001";

describe("groupes", () => {
  it("un nom de 1 à 80 caractères, espaces autour retirés", () => {
    expect(groupCreateSchema.parse({ type: "tribe", name: "  Tribu Nord  " }).name).toBe(
      "Tribu Nord",
    );
    expect(groupCreateSchema.safeParse({ type: "tribe", name: "   " }).success).toBe(false);
    expect(groupCreateSchema.safeParse({ type: "tribe", name: "x".repeat(81) }).success).toBe(
      false,
    );
  });
  it("un type connu seulement", () => {
    expect(groupCreateSchema.safeParse({ type: "club", name: "X" }).success).toBe(false);
  });
  it("renommer : un identifiant de groupe", () => {
    expect(
      groupRenameSchema.safeParse({ type: "department", groupId: UUID, name: "Louange" }).success,
    ).toBe(true);
    expect(
      groupRenameSchema.safeParse({ type: "department", groupId: "x", name: "Louange" }).success,
    ).toBe(false);
  });
});

describe("réglages", () => {
  it("les valeurs d'un formulaire (texte) deviennent des nombres", () => {
    expect(
      churchSettingsSchema.parse({
        absenceThreshold: "3",
        deptJoinPolicy: "members",
        notesRetentionYears: "7",
      }),
    ).toEqual({ absenceThreshold: 3, deptJoinPolicy: "members", notesRetentionYears: 7 });
  });
  it.each([
    ["seuil de 0", { absenceThreshold: "0", deptJoinPolicy: "all", notesRetentionYears: "5" }],
    ["durée de 0 an", { absenceThreshold: "2", deptJoinPolicy: "all", notesRetentionYears: "0" }],
    [
      "durée de 11 ans",
      { absenceThreshold: "2", deptJoinPolicy: "all", notesRetentionYears: "11" },
    ],
    [
      "politique inconnue",
      { absenceThreshold: "2", deptJoinPolicy: "tous", notesRetentionYears: "5" },
    ],
    [
      "seuil non entier",
      { absenceThreshold: "2.5", deptJoinPolicy: "all", notesRetentionYears: "5" },
    ],
  ])("%s : refusé", (_cas, valeurs) => {
    expect(churchSettingsSchema.safeParse(valeurs).success).toBe(false);
  });
});

// Socle de la planche · icône d'un département (liste fermée) et lien WhatsApp d'une tribu (chat.whatsapp.com seulement)
describe("groupPresentationSchema", () => {
  const ID = "d1000000-0000-4000-8000-000000000003";

  it("une icône de la liste, ou aucune", () => {
    expect(
      groupPresentationSchema.parse({ type: "department", groupId: ID, icon: "music" }),
    ).toEqual({ type: "department", groupId: ID, icon: "music" });
    expect(
      groupPresentationSchema.safeParse({ type: "department", groupId: ID, icon: null }).success,
    ).toBe(true);
    expect(DEPARTMENT_ICONS).toContain("door");
  });

  it("refuse une icône hors de la liste (jamais un nom libre)", () => {
    for (const icon of ["guitare", "<svg>", "Music"]) {
      expect(
        groupPresentationSchema.safeParse({ type: "department", groupId: ID, icon }).success,
      ).toBe(false);
    }
  });

  it("un lien d'invitation WhatsApp, ou vide pour le retirer", () => {
    expect(
      groupPresentationSchema.parse({
        type: "tribe",
        groupId: ID,
        whatsapp: " https://chat.whatsapp.com/AbCdEfGhIj12345 ",
      }),
    ).toEqual({
      type: "tribe",
      groupId: ID,
      whatsapp: "https://chat.whatsapp.com/AbCdEfGhIj12345",
    });
    expect(groupPresentationSchema.parse({ type: "tribe", groupId: ID, whatsapp: "" })).toEqual({
      type: "tribe",
      groupId: ID,
      whatsapp: null,
    });
  });

  it("refuse toute autre adresse", () => {
    for (const whatsapp of [
      "http://chat.whatsapp.com/AbCdEfGhIj12345",
      "https://exemple.test/AbCdEfGhIj12345",
      "https://chat.whatsapp.com.exemple.test/AbCdEfGhIj",
      "https://chat.whatsapp.com/abc",
      "javascript:alert(1)",
    ]) {
      expect(
        groupPresentationSchema.safeParse({ type: "tribe", groupId: ID, whatsapp }).success,
        whatsapp,
      ).toBe(false);
    }
  });

  it("l'icône choisie dans Structures passe avant tout", () => {
    expect(iconeDuDepartement("Chantres", "heart")).toBe("heart");
  });

  it("sans icône choisie, elle se devine d'après le nom, sans accents ni majuscules", () => {
    expect(iconeDuDepartement("Chantres (fictif)", null)).toBe("music");
    expect(iconeDuDepartement("Louange et adoration", null)).toBe("music");
    expect(iconeDuDepartement("Médias", null)).toBe("camera");
    expect(iconeDuDepartement("Communication (fictif)", null)).toBe("megaphone");
    expect(iconeDuDepartement("ACCUEIL ET PROTOCOLE", null)).toBe("door");
    expect(iconeDuDepartement("École du dimanche", undefined)).toBe("smile");
    expect(iconeDuDepartement("Intercession", null)).toBe("lamp");
    expect(iconeDuDepartement("Assainissement (fictif)", null)).toBe("home");
  });

  it("un nom sans mot connu garde l'icône neutre", () => {
    expect(iconeDuDepartement("Équipe Bethel", null)).toBe("layers");
    // Le début d'un MOT seulement : « Personne » ne devient pas « son » (caméra)
    expect(iconeDuDepartement("Personnes ressources", null)).toBe("layers");
  });
});
