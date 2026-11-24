import { describe, expect, it } from "vitest";
import { livePlatformSchema, startLiveSchema } from "./live";

const ID = "a2200000-0000-4000-8000-000000000001";

// V06-11 · Les plateformes du direct : un lien https public seulement (il s'ouvre chez les fidèles)
describe("livePlatformSchema", () => {
  it.each([
    "https://www.youtube.com/@eglise-fictive",
    "https://facebook.com/eglise.fictive/live?x=1",
  ])("accepte %s", (lien) => {
    expect(livePlatformSchema.safeParse({ nom: "Direct", lien }).success).toBe(true);
  });
  it.each([
    "http://facebook.com/eglise",
    "javascript:alert(1)",
    "https://localhost",
    "https://facebook.com/une eglise",
    `https://exemple.test/${"x".repeat(500)}`,
  ])("refuse %s", (lien) => {
    expect(livePlatformSchema.safeParse({ nom: "Direct", lien }).success).toBe(false);
  });
  it("position 0 par défaut, bornée", () => {
    expect(livePlatformSchema.parse({ nom: "A", lien: "https://a.test" }).position).toBe(0);
    expect(
      livePlatformSchema.safeParse({ nom: "A", lien: "https://a.test", position: 100 }).success,
    ).toBe(false);
  });
});

describe("startLiveSchema", () => {
  it("au moins une plateforme, sans doublon", () => {
    expect(startLiveSchema.parse({ plateformes: [ID, ID] }).plateformes).toEqual([ID]);
    expect(startLiveSchema.safeParse({ plateformes: [] }).success).toBe(false);
    expect(startLiveSchema.safeParse({ plateformes: ["facebook"] }).success).toBe(false);
  });
});
