import { describe, expect, it } from "vitest";
import {
  VERSION_VISITE,
  cleStockageVisite,
  cleVisite,
  espaceVisiteSchema,
  visiteAFaire,
} from "./visite";

// Visite guidée · Ce qui décide de la montrer : la marque du compte (user_metadata), par espace et par version
describe("visiteAFaire", () => {
  it("la montre à un compte qui ne l'a jamais vue", () => {
    expect(visiteAFaire({ sub: "x", user_metadata: {} }, "fidele")).toBe(true);
    expect(visiteAFaire({ sub: "x" }, "admin")).toBe(true);
  });

  it("ne la remontre pas une fois vue, espace par espace", () => {
    const claims = { user_metadata: { visite_fidele: VERSION_VISITE } };
    expect(visiteAFaire(claims, "fidele")).toBe(false);
    expect(visiteAFaire(claims, "admin")).toBe(true);
  });

  it("la remontre si la marque est d'une version plus ancienne ou illisible", () => {
    for (const valeur of [VERSION_VISITE - 1, "1", true, null, 1.5]) {
      expect(visiteAFaire({ user_metadata: { visite_admin: valeur } }, "admin")).toBe(true);
    }
  });

  it("ne la montre pas sans jeton lisible", () => {
    expect(visiteAFaire(null, "fidele")).toBe(false);
    expect(visiteAFaire(undefined, "fidele")).toBe(false);
    expect(visiteAFaire({ user_metadata: "texte" }, "fidele")).toBe(false);
  });
});

describe("les clés", () => {
  it("une clé de compte et une clé d'appareil par espace, versionnée sur l'appareil", () => {
    expect(cleVisite("fidele")).toBe("visite_fidele");
    expect(cleStockageVisite("admin")).toBe(`kairo.visite.admin.v${VERSION_VISITE}`);
  });

  it("refuse un espace inconnu", () => {
    expect(espaceVisiteSchema.safeParse("console").success).toBe(false);
  });
});
