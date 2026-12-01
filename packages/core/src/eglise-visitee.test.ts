import { describe, expect, it } from "vitest";
import { egliseVisiteeSchema } from "./eglise-visitee";

const BASE = { name: "Église fictive", city: "Montréal", timezone: "America/Toronto" };

describe("egliseVisiteeSchema", () => {
  it("lit la réponse de la base", () => {
    expect(
      egliseVisiteeSchema.safeParse({
        ...BASE,
        services: [{ title: "Veillée", starts_at: "2026-12-04T23:00:00Z", location: null }],
      }).success,
    ).toBe(true);
  });

  it("accepte une église sans ville ni programme à venir", () => {
    expect(egliseVisiteeSchema.safeParse({ ...BASE, city: null, services: [] }).success).toBe(
      true,
    );
  });

  it("refuse plus de trois programmes ou une forme inattendue", () => {
    const s = { title: "Culte", starts_at: "2026-12-06T15:00:00Z", location: "Salle" };
    expect(egliseVisiteeSchema.safeParse({ ...BASE, services: [s, s, s, s] }).success).toBe(false);
    expect(egliseVisiteeSchema.safeParse({ ...BASE, name: "", services: [] }).success).toBe(false);
    expect(egliseVisiteeSchema.safeParse(null).success).toBe(false);
  });
});
