import { describe, expect, it } from "vitest";
import { candidatsFormationSchema, membreFormationSchema } from "./formation";

const ID = "ad000000-0000-4000-8000-000000000009";

describe("membreFormationSchema", () => {
  it("accepte une personne et un rôle de toute l'église", () => {
    expect(membreFormationSchema.safeParse({ personne: ID, role: "welcome" }).success).toBe(true);
  });

  it("refuse un rôle de tribu ou de département, « member », ou un identifiant inventé", () => {
    expect(membreFormationSchema.safeParse({ personne: ID, role: "tribe_leader" }).success).toBe(
      false,
    );
    expect(membreFormationSchema.safeParse({ personne: ID, role: "member" }).success).toBe(false);
    expect(membreFormationSchema.safeParse({ personne: "abc", role: "pastor" }).success).toBe(
      false,
    );
  });
});

describe("candidatsFormationSchema", () => {
  it("lit la liste de la base", () => {
    expect(
      candidatsFormationSchema.safeParse([
        { person_id: ID, first_name: "Aline", last_name: "Exemple", roles: ["welcome"] },
      ]).success,
    ).toBe(true);
    expect(candidatsFormationSchema.safeParse([{ person_id: ID }]).success).toBe(false);
  });
});
