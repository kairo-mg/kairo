import { describe, expect, it } from "vitest";
import {
  INVITABLE_ROLES,
  generateInvitationToken,
  hashInvitationToken,
  invitationFormSchema,
  invitationTokenSchema,
} from "./invitations";
import { SENSITIVE_ROLES } from "./schemas/roles";

describe("jeton d'invitation", () => {
  it("43 caractères base64url (32 octets), conforme au schéma", () => {
    const jeton = generateInvitationToken();
    expect(jeton).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(invitationTokenSchema.safeParse(jeton).success).toBe(true);
  });

  it("jamais deux fois le même (1 000 tirages)", () => {
    const jetons = new Set(Array.from({ length: 1000 }, generateInvitationToken));
    expect(jetons.size).toBe(1000);
  });

  it("l'empreinte est le SHA-256 en hexadécimal, comme dans la base (encode(sha256(...), 'hex'))", async () => {
    // Valeur connue (vecteur de test officiel de SHA-256)
    expect(await hashInvitationToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(await hashInvitationToken(generateInvitationToken())).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each(["", "trop-court", "a".repeat(44), "a".repeat(42) + "=", "a".repeat(42) + "/"])(
    "refuse le jeton %j",
    (jeton) => {
      expect(invitationTokenSchema.safeParse(jeton).success).toBe(false);
    },
  );
});

describe("invitationFormSchema", () => {
  it("accepte une invitation à l'accueil, met le courriel en minuscules et retire les espaces des noms", () => {
    expect(
      invitationFormSchema.parse({
        email: " Nouvelle@Test.Local ",
        firstName: " Nouvelle ",
        lastName: "Accueil",
        role: "welcome",
      }),
    ).toEqual({
      email: "nouvelle@test.local",
      firstName: "Nouvelle",
      lastName: "Accueil",
      role: "welcome",
    });
  });

  it("aucun rôle sensible n'est invitable (décision 21)", () => {
    for (const role of SENSITIVE_ROLES) {
      expect(INVITABLE_ROLES).not.toContain(role as never);
      expect(
        invitationFormSchema.safeParse({ email: "a@b.co", firstName: "A", lastName: "B", role })
          .success,
      ).toBe(false);
    }
  });

  it.each([
    ["un prénom vide", { firstName: "   " }],
    ["un nom trop long", { lastName: "x".repeat(101) }],
    ["un courriel invalide", { email: "pas-un-courriel" }],
    ["le rôle membre (une invitation est pour un responsable)", { role: "member" }],
  ])("refuse %s", (_cas, changement) => {
    expect(
      invitationFormSchema.safeParse({
        email: "a@b.co",
        firstName: "A",
        lastName: "B",
        role: "welcome",
        ...changement,
      }).success,
    ).toBe(false);
  });
});
