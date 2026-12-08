import { describe, expect, it } from "vitest";
import {
  messageParagraphs,
  emailAnnouncementsSchema,
  messageAudienceFormSchema,
  messageAudienceSchema,
  messageSendSchema,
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

describe("l'écran d'envoi (V06-06)", () => {
  it("« femmes de l'assemblée de 18 à 35 ans » devient une audience déclarative", () => {
    expect(
      messageAudienceFormSchema.parse({
        groupe: "church",
        statut: "assembly",
        sexe: "female",
        age: "18-35",
      }),
    ).toEqual({
      cible: { type: "church" },
      statuts: ["assembly"],
      sexe: "female",
      age: { min: 18, max: 35 },
    });
  });
  it("« 60 ans et plus » n'a pas d'âge maximum ; un département garde son identifiant", () => {
    expect(messageAudienceFormSchema.parse({ groupe: `department:${TRIBU}`, age: "60+" })).toEqual({
      cible: { type: "department", id: TRIBU },
      age: { min: 60 },
    });
  });
  it.each([
    ["un groupe inconnu", { groupe: "tous" }],
    ["une tribu sans identifiant", { groupe: "tribe:" }],
    ["un statut hors de l'écran", { groupe: "church", statut: "child" }],
    ["une tranche d'âge inventée", { groupe: "church", age: "10-20" }],
  ])("%s : refusé", (_cas, saisie) => {
    expect(messageAudienceFormSchema.safeParse(saisie).success).toBe(false);
  });
  it("le titre et le texte sont nettoyés ; « afficher sur l'accueil » est un oui ou rien", () => {
    const id = "a2300000-0000-4000-8000-000000000001";
    expect(
      messageSendSchema.parse({ id, titre: " Repas ", texte: " Texte ", accueil: "oui" }),
    ).toEqual({
      id,
      titre: "Repas",
      texte: "Texte",
      accueil: true,
    });
    expect(messageSendSchema.parse({ id, titre: "Repas", texte: "Texte" }).accueil).toBe(false);
    expect(messageSendSchema.safeParse({ id, titre: "  ", texte: "Texte" }).success).toBe(false);
  });
});

describe("messageParagraphs (V06-07, V06-09)", () => {
  it("une ligne vide sépare deux paragraphes, quelle que soit la fin de ligne", () => {
    expect(messageParagraphs("Bonjour\r\n\r\nÀ dimanche\nSans faute\n\n\n")).toEqual([
      "Bonjour",
      "À dimanche\nSans faute",
    ]);
    expect(messageParagraphs("   ")).toEqual([]);
  });
});
