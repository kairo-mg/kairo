import { describe, expect, it } from "vitest";
import { welcomeMembershipSchema } from "./welcome";
const valid = {
  firstName: " Aînée ",
  lastName: "Fictive",
  sex: "female",
  consent: "oui",
  consentVersion: "v1",
};
describe("fiche par l'accueil", () => {
  it("accepte sans contact et normalise le nom", () => {
    expect(welcomeMembershipSchema.parse(valid).firstName).toBe("Aînée");
  });
  it.each([
    { firstName: "" },
    { lastName: "x".repeat(101) },
    { sex: "autre" },
    { consent: "" },
    { consentVersion: "v2" },
  ])("refuse %o", (change) => {
    expect(welcomeMembershipSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});
