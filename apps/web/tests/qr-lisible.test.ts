import { createHash } from "node:crypto";
import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { lisibleParLeScanner, qrLisible, svgQrLisible } from "../lib/qr-lisible";

// Des jetons comme ceux des cartes (32 octets, base64url), fixes pour que le test soit le même à chaque fois
const jetons = Array.from({ length: 120 }, (_, i) =>
  createHash("sha256").update(`carte-${i}`).digest("base64url"),
);

describe("QR lisibles par le scanner de l'application", () => {
  it("certains QR du masque par défaut ne sont pas lus : le cas existe bien", () => {
    const difficiles = jetons.filter(
      (j) => !lisibleParLeScanner(j, QRCode.create(j, { errorCorrectionLevel: "M" }), 4),
    );
    expect(difficiles.length).toBeGreaterThan(0);
  });

  it("le QR choisi est toujours lu, et garde le même contenu", () => {
    for (const jeton of jetons)
      expect(lisibleParLeScanner(jeton, qrLisible(jeton, 4), 4)).toBe(true);
  });

  it("le SVG dessine le QR choisi (même masque)", async () => {
    const difficile = jetons.find(
      (j) => !lisibleParLeScanner(j, QRCode.create(j, { errorCorrectionLevel: "M" }), 4),
    )!;
    const choisi = qrLisible(difficile, 4);
    const attendu = await QRCode.toString(difficile, {
      type: "svg",
      margin: 4,
      errorCorrectionLevel: "M",
      maskPattern: choisi.maskPattern,
    });
    expect(await svgQrLisible(difficile, 4)).toBe(attendu);
  });

  it("une adresse de QR d'entrée (marge 2) est lue aussi", () => {
    const adresse =
      "https://vdh.example.test/c/saint-hyacinthe?t=abc123&service=0c000000-0000-4000";
    expect(lisibleParLeScanner(adresse, qrLisible(adresse, 2), 2)).toBe(true);
  });
});
