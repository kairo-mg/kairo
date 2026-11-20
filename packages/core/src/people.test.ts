import { describe, expect, it } from "vitest";
import { correspondAuNom, peopleFilterSchema, tribeAssignSchema } from "./people";

// V03-08, V03-12 · Recherche dans la liste des fidèles, assignation d'une tribu.
const UUID = "d1000000-0000-4000-8000-000000000001";

describe("peopleFilterSchema", () => {
  it("des filtres valides", () => {
    expect(peopleFilterSchema.parse({ q: " Marie ", tribu: UUID, statut: "member" })).toEqual({
      q: "Marie",
      tribu: UUID,
      statut: "member",
    });
  });
  it("une adresse trafiquée : les valeurs invalides deviennent « pas de filtre »", () => {
    expect(
      peopleFilterSchema.parse({ q: "x".repeat(200), tribu: "'; drop", statut: "roi" }),
    ).toEqual({
      q: "",
      tribu: undefined,
      statut: undefined,
    });
  });
  it("rien : aucun filtre", () => {
    expect(peopleFilterSchema.parse({})).toEqual({ q: "" });
  });
});

describe("correspondAuNom", () => {
  it("sans accents ni majuscules, mots dans n'importe quel ordre", () => {
    expect(correspondAuNom("elise", "Élise", "Tremblay")).toBe(true);
    expect(correspondAuNom("tremblay el", "Élise", "Tremblay")).toBe(true);
    expect(correspondAuNom("marc", "Élise", "Tremblay")).toBe(false);
    expect(correspondAuNom("  ", "Élise", "Tremblay")).toBe(true);
  });
});

describe("tribeAssignSchema", () => {
  it("une tribu, ou « aucune »", () => {
    expect(tribeAssignSchema.parse({ membershipId: UUID, tribu: UUID }).tribu).toBe(UUID);
    expect(tribeAssignSchema.parse({ membershipId: UUID, tribu: "aucune" }).tribu).toBeNull();
    expect(tribeAssignSchema.safeParse({ membershipId: UUID, tribu: "x" }).success).toBe(false);
  });
});
