import { describe, expect, it } from "vitest";
import {
  adminNotificationReadSchema,
  adminNotificationsSchema,
  adresseNotificationAdmin,
} from "./notifications-admin";

const ID = "a1000000-0000-4000-8000-000000000001";

describe("adminNotificationsSchema", () => {
  it("lit la réponse de la base", () => {
    expect(
      adminNotificationsSchema.safeParse({
        unread: 1,
        items: [
          {
            kind: "department",
            id: ID,
            created_at: "2026-12-01T10:00:00Z",
            read: false,
            person_name: "Fidèle Test",
            detail: "Chantres (fictif)",
            membership_id: ID,
          },
        ],
      }).success,
    ).toBe(true);
  });
  it("refuse une sorte inconnue ou un compte négatif", () => {
    expect(adminNotificationsSchema.safeParse({ unread: -1, items: [] }).success).toBe(false);
    expect(
      adminNotificationsSchema.safeParse({
        unread: 0,
        items: [
          {
            kind: "note",
            id: ID,
            created_at: "x",
            read: false,
            person_name: "A",
            detail: null,
            membership_id: null,
          },
        ],
      }).success,
    ).toBe(false);
  });
});

describe("adminNotificationReadSchema et adresses", () => {
  it("un élément : sa sorte et son identifiant", () => {
    expect(adminNotificationReadSchema.safeParse({ kind: "role", id: ID }).success).toBe(true);
    expect(adminNotificationReadSchema.safeParse({ kind: "role", id: "1" }).success).toBe(false);
  });
  it("chaque sorte mène à l'écran où elle se décide", () => {
    expect(adresseNotificationAdmin("absence")).toBe("/admin/alertes");
    expect(adresseNotificationAdmin("department")).toBe("/admin/demandes");
    expect(adresseNotificationAdmin("invitation")).toBe("/admin/fideles/inviter");
    expect(adresseNotificationAdmin("role")).toBe("/admin/roles");
  });
});
