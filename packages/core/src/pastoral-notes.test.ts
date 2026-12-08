import { describe, it, expect } from "vitest";
import {
  pastoralMembershipSchema,
  pastoralNoteSchema,
  pastoralNoteRowSchema,
} from "./pastoral-notes";
const id = "ae000000-0000-4000-8000-000000000009";
describe("notes pastorales", () => {
  it("valide une note et retire les espaces périphériques", () =>
    expect(pastoralNoteSchema.parse({ membershipId: id, body: "  Note fictive  " }).body).toBe(
      "Note fictive",
    ));
  it.each(["", "   ", "x".repeat(10001)])("refuse le contenu invalide", (body) =>
    expect(pastoralNoteSchema.safeParse({ membershipId: id, body }).success).toBe(false),
  );
  it("accepte la limite de dix mille caractères", () =>
    expect(
      pastoralNoteSchema.safeParse({ membershipId: id, body: "x".repeat(10000) }).success,
    ).toBe(true));
  it("refuse une cible invalide", () => {
    expect(pastoralMembershipSchema.safeParse("autre").success).toBe(false);
    expect(pastoralNoteSchema.safeParse({ membershipId: "autre", body: "note" }).success).toBe(
      false,
    );
  });
  it("refuse un auteur ou une restriction choisis par le client", () =>
    expect(
      pastoralNoteSchema.safeParse({ membershipId: id, body: "note", restricted: true }).success,
    ).toBe(false));
  it("valide une ligne serveur et refuse des champs inattendus", () => {
    const row = {
      id,
      body: "Note fictive",
      created_at: "2026-11-22T00:00:00+00:00",
      author_person_id: id,
      restricted: false,
    };
    expect(pastoralNoteRowSchema.safeParse(row).success).toBe(true);
    expect(pastoralNoteRowSchema.safeParse({ ...row, contact: "interdit" }).success).toBe(false);
  });
});
