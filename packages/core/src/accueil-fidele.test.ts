import { describe, expect, it } from "vitest";
import { accueilFideleSchema } from "./accueil-fidele";

// Lot P2 · La forme rendue par fidele_home : complète, minimale (sans église), et refusée si elle change.
const ID = "0c000000-0000-4000-8000-000000000001";
const complet = {
  first_name: "Lecteur",
  church: { id: ID, name: "Église fictive", timezone: "America/Toronto" },
  verse: { reference: "Jean 3.16", text: "Texte fictif", day_of_year: 330 },
  unread: 2,
  streak: { current_weeks: 4, lit: true },
  live: { id: ID, platforms: ["YouTube"] },
  announcements: [
    {
      id: ID,
      title: "Annonce",
      sent_at: "2026-11-30T10:00:00+00:00",
      target_type: "church",
      target_name: null,
    },
  ],
  agenda: true,
  next_service: {
    id: ID,
    title: "Culte",
    starts_at: "2026-12-06T15:00:00+00:00",
    ends_at: "2026-12-06T16:30:00+00:00",
    location: "Salle",
    group_name: null,
  },
  saved_verse_id: null,
  saved_service_id: ID,
};

describe("accueilFideleSchema", () => {
  it("accepte l'accueil complet", () => {
    expect(accueilFideleSchema.parse(complet)).toEqual(complet);
  });
  it("accepte un accueil sans église (fiche sans appartenance active)", () => {
    const minimal = {
      ...complet,
      church: null,
      verse: null,
      streak: null,
      live: null,
      announcements: [],
      agenda: false,
      next_service: null,
      saved_verse_id: null,
      saved_service_id: null,
    };
    expect(accueilFideleSchema.safeParse(minimal).success).toBe(true);
  });
  it("refuse une forme inattendue", () => {
    expect(accueilFideleSchema.safeParse(null).success).toBe(false);
    expect(accueilFideleSchema.safeParse({ ...complet, unread: -1 }).success).toBe(false);
    expect(accueilFideleSchema.safeParse({ ...complet, church: { id: "pas-un-id" } }).success).toBe(
      false,
    );
    expect(
      accueilFideleSchema.safeParse({
        ...complet,
        announcements: [...Array(4)].map(() => complet.announcements[0]),
      }).success,
    ).toBe(false);
  });
});
