import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

// Lot M · Les en-têtes de sécurité de next.config.ts : sur TOUTES les réponses, à côté de X-Robots-Tag (décision 19).
// Le passage réel par le serveur est vérifié par les tests de parcours (e2e/decision-19.spec.ts pour X-Robots-Tag).
describe("les en-têtes de sécurité (next.config.ts)", () => {
  it("toutes les réponses : pas d'indexation, pas de cadre, pas de devinette de type, référent limité", async () => {
    const regles = (await nextConfig.headers?.()) ?? [];
    const toutes = regles.find((regle) => regle.source === "/:path*");
    expect(toutes?.headers).toEqual(
      expect.arrayContaining([
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ]),
    );
  });

  it("pas d'en-tête X-Powered-By", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
