import { describe, expect, it } from "vitest";
import {
  emailAnnouncementsSchema,
  messageAudienceSchema,
  unsubscribeTokenSchema,
} from "./messages";

const TRIBU = "d1000000-0000-4000-8000-000000000001";

describe("audience d'un message (V06-05, décision 13)", () => {
  it.each([
    [{ cible: { type: "church" } }],
    [{ cible: { type: "tribe", id: TRIBU } }],
    [{ cible: { type: "leaders" }, statuts: ["member", "assembly"] }],
    [{ cible: { type: "church" }, sexe: "female", age: { min: 18, max: 35 } }],
  ])("%j : acceptée", (audience) => {
    expect(messageAudienceSchema.safeParse(audience).success).toBe(true);
  });
  it.each([
    ["sans cible", {}],
    ["une cible inconnue", { cible: { type: "tous" } }],
    ["une tribu sans identifiant", { cible: { type: "tribe" } }],
    ["un champ en trop", { cible: { type: "church" }, requete: "drop table" }],
    ["un champ en trop dans la cible", { cible: { type: "church", id: TRIBU } }],
    ["un statut inconnu", { cible: { type: "church" }, statuts: ["vip"] }],
    ["une liste de statuts vide", { cible: { type: "church" }, statuts: [] }],
    ["un âge à l'envers", { cible: { type: "church" }, age: { min: 40, max: 18 } }],
    ["un âge non entier", { cible: { type: "church" }, age: { min: 17.5 } }],
  ])("%s : refusée", (_cas, audience) => {
    expect(messageAudienceSchema.safeParse(audience).success).toBe(false);
  });
});

describe("courriels d'annonces (V06-08)", () => {
  it("le choix oui ou non, pour une église", () => {
    expect(
      emailAnnouncementsSchema.parse({
        churchId: "0c000000-0000-4000-8000-000000000001",
        consent: "oui",
      }).consent,
    ).toBe(true);
    expect(emailAnnouncementsSchema.safeParse({ churchId: "x", consent: "oui" }).success).toBe(
      false,
    );
  });
  it("le jeton de désabonnement : appartenance et signature", () => {
    expect(
      unsubscribeTokenSchema.safeParse(`ae000003-0000-4000-8000-000000000001.${"a".repeat(43)}`)
        .success,
    ).toBe(true);
    expect(unsubscribeTokenSchema.safeParse("ae000003.court").success).toBe(false);
    expect(unsubscribeTokenSchema.safeParse(`<script>.${"a".repeat(43)}`).success).toBe(false);
  });
});
