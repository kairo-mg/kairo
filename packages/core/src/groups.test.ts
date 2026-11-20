import { describe, expect, it } from "vitest";
import { churchSettingsSchema, groupCreateSchema, groupRenameSchema } from "./groups";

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
