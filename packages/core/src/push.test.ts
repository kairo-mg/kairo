import { describe, expect, it } from "vitest";
import {
  abonnementExpire,
  heureCourte,
  notificationPreferencesSchema,
  pushSubscriptionSchema,
} from "./push";

const CLE = `B${"A".repeat(86)}`;
const SECRET = "a".repeat(22);

describe("l'abonnement d'un appareil (V06-18)", () => {
  it("accepte ce que rend PushSubscription.toJSON()", () => {
    const r = pushSubscriptionSchema.safeParse({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc:def",
      expirationTime: null,
      keys: { p256dh: CLE, auth: SECRET },
    });
    expect(r.success).toBe(true);
  });
  it("refuse une adresse sans https, avec un espace ou sans chemin", () => {
    for (const endpoint of [
      "http://push.exemple.test/1",
      "javascript:alert(1)",
      "https://push.exemple.test/a b",
      "https://push.exemple.test",
    ]) {
      expect(
        pushSubscriptionSchema.safeParse({ endpoint, keys: { p256dh: CLE, auth: SECRET } }).success,
      ).toBe(false);
    }
  });
  it("refuse des clés qui ne sont pas en base64url ou de la mauvaise longueur", () => {
    const base = { endpoint: "https://push.exemple.test/1" };
    expect(
      pushSubscriptionSchema.safeParse({ ...base, keys: { p256dh: "court", auth: SECRET } })
        .success,
    ).toBe(false);
    expect(
      pushSubscriptionSchema.safeParse({
        ...base,
        keys: { p256dh: CLE, auth: `${"a".repeat(21)}=` },
      }).success,
    ).toBe(false);
  });
});

describe("les préférences des notifications (V06-18)", () => {
  const champs = {
    churchId: "0c000000-0000-4000-8000-000000000001",
    announcements: "on",
    groups: null,
    live: "on",
    quietHours: "on",
    quietStart: "22:00",
    quietEnd: "07:00",
  };
  it("une case cochée vaut oui, absente vaut non", () => {
    const r = notificationPreferencesSchema.parse(champs);
    expect(r).toMatchObject({
      announcements: true,
      groups: false,
      live: true,
      alerts: false,
      quietHours: true,
      liveDuringQuiet: false,
    });
  });
  it("refuse une heure invalide ou une plage vide", () => {
    expect(
      notificationPreferencesSchema.safeParse({ ...champs, quietStart: "24:00" }).success,
    ).toBe(false);
    expect(notificationPreferencesSchema.safeParse({ ...champs, quietStart: "7:00" }).success).toBe(
      false,
    );
    expect(
      notificationPreferencesSchema.safeParse({ ...champs, quietStart: "07:00" }).success,
    ).toBe(false);
  });
  it("refuse une case à une autre valeur que « on »", () => {
    expect(notificationPreferencesSchema.safeParse({ ...champs, live: "true" }).success).toBe(
      false,
    );
  });
  it("l'heure de la base s'affiche sans secondes", () => {
    expect(heureCourte("22:00:00")).toBe("22:00");
  });
});

describe("un appareil expiré", () => {
  it("404 et 410 seulement", () => {
    expect(abonnementExpire(404)).toBe(true);
    expect(abonnementExpire(410)).toBe(true);
    expect(abonnementExpire(429)).toBe(false);
    expect(abonnementExpire(500)).toBe(false);
    expect(abonnementExpire(undefined)).toBe(false);
  });
});
