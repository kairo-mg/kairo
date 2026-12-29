import { describe, expect, it } from "vitest";
import fr from "../../../packages/i18n/messages/fr.json";
import { sansTextesLegaux } from "../lib/messages-client";

describe("textes envoyés au navigateur", () => {
  it("retire les textes légaux et garde tout le reste", () => {
    const client = sansTextesLegaux(fr);
    expect("legal" in client).toBe(false);
    expect(Object.keys(client).sort()).toEqual(
      Object.keys(fr)
        .filter((cle) => cle !== "legal")
        .sort(),
    );
    expect(client.fidele).toBe(fr.fidele);
  });

  it("ne modifie pas les messages reçus", () => {
    const messages = { legal: { a: "x" }, autre: { b: "y" } };
    sansTextesLegaux(messages);
    expect(messages.legal).toEqual({ a: "x" });
  });
});
