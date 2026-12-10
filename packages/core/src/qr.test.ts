import { describe, expect, it } from "vitest";
import {
  adresseEntreeScannee,
  ENTRY_COOKIE_SECONDS,
  QR_WINDOW_SECONDS,
  qrToken,
  qrWindow,
  signEntryCookie,
  verifyEntryCookie,
  verifyQrToken,
} from "./qr";

// V03-01 · Le jeton du QR tournant (fenêtre courante et précédente seulement) et le cookie d'entrée signé.
const SECRET = "un-secret-de-test-de-plus-de-32-caracteres";
const VDH = { community: "0a000000-0000-4000-8000-000000000001", slug: "saint-hyacinthe" };
const MAINTENANT = 1_795_000_000_000;
const fenetre = qrWindow(MAINTENANT);

describe("verifyQrToken", () => {
  it("la fenêtre courante et la précédente : acceptées", async () => {
    expect(await verifyQrToken(SECRET, VDH, await qrToken(SECRET, VDH, fenetre), MAINTENANT)).toBe(
      true,
    );
    expect(
      await verifyQrToken(SECRET, VDH, await qrToken(SECRET, VDH, fenetre - 1), MAINTENANT),
    ).toBe(true);
  });

  it("un QR de plus d'une minute : refusé", async () => {
    expect(
      await verifyQrToken(SECRET, VDH, await qrToken(SECRET, VDH, fenetre - 2), MAINTENANT),
    ).toBe(false);
  });

  it("un QR « du futur » (horloge trafiquée) : refusé", async () => {
    expect(
      await verifyQrToken(SECRET, VDH, await qrToken(SECRET, VDH, fenetre + 1), MAINTENANT),
    ).toBe(false);
  });

  it.each([
    ["une autre église", { ...VDH, slug: "montreal" }],
    ["une autre communauté", { ...VDH, community: "0a000000-0000-4000-8000-000000000002" }],
  ])("le jeton d'une église ne vaut pas pour %s", async (_cas, autre) => {
    const jeton = await qrToken(SECRET, VDH, fenetre);
    expect(await verifyQrToken(SECRET, autre, jeton, MAINTENANT)).toBe(false);
  });

  it.each([
    ["un autre secret", "un-autre-secret-de-plus-de-32-caracteres!", undefined],
    ["un secret trop court (fermé)", "court", undefined],
    ["un jeton mal formé", SECRET, "pas-un-jeton"],
    ["sans jeton", SECRET, null],
  ])("%s : refusé", async (_cas, secret, jeton) => {
    const valable = await qrToken(SECRET, VDH, fenetre);
    expect(
      await verifyQrToken(secret, VDH, jeton === undefined ? valable : jeton, MAINTENANT),
    ).toBe(false);
  });

  it("le jeton change toutes les 30 secondes", async () => {
    expect(QR_WINDOW_SECONDS).toBe(30);
    expect(await qrToken(SECRET, VDH, fenetre)).not.toBe(await qrToken(SECRET, VDH, fenetre + 1));
    expect(await qrToken(SECRET, VDH, fenetre)).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });
});

describe("cookie d'entrée", () => {
  it("signé : il rend l'église ; valable 20 minutes", async () => {
    const cookie = await signEntryCookie(SECRET, VDH, MAINTENANT);
    expect(await verifyEntryCookie(SECRET, cookie, MAINTENANT)).toEqual(VDH);
    expect(
      await verifyEntryCookie(SECRET, cookie, MAINTENANT + (ENTRY_COOKIE_SECONDS - 1) * 1000),
    ).toEqual(VDH);
    expect(
      await verifyEntryCookie(SECRET, cookie, MAINTENANT + ENTRY_COOKIE_SECONDS * 1000),
    ).toBeNull();
  });

  it("trafiqué (autre église, expiration repoussée) : refusé", async () => {
    const cookie = await signEntryCookie(SECRET, VDH, MAINTENANT);
    const [c, , e, s] = cookie.split(".");
    expect(await verifyEntryCookie(SECRET, `${c}.montreal.${e}.${s}`, MAINTENANT)).toBeNull();
    expect(
      await verifyEntryCookie(SECRET, `${c}.saint-hyacinthe.9999999999.${s}`, MAINTENANT),
    ).toBeNull();
    expect(
      await verifyEntryCookie("un-autre-secret-de-plus-de-32-caracteres!", cookie, MAINTENANT),
    ).toBeNull();
    expect(await verifyEntryCookie(SECRET, "n'importe quoi", MAINTENANT)).toBeNull();
  });
});

// Lot E1 · Le scanner de l'écran « Présence » ne suit que l'entrée d'une église de CETTE application
describe("adresseEntreeScannee", () => {
  const ORIGINE = "https://vdh.exemple.test";
  const CULTE = "ed000000-0000-4000-8000-000000000003";

  it("accepte l'adresse de l'entrée affichée par l'église, et rend un chemin relatif", () => {
    expect(adresseEntreeScannee(`${ORIGINE}/c/saint-hyacinthe?t=abc_DEF-123`)).toBe(
      "/c/saint-hyacinthe?t=abc_DEF-123",
    );
    expect(adresseEntreeScannee(` ${ORIGINE}/c/saint-hyacinthe?t=abc&service=${CULTE} `)).toBe(
      `/c/saint-hyacinthe?t=abc&service=${CULTE}`,
    );
  });

  // Lot R6 · Une affiche imprimée avant un changement de domaine, la préproduction à plusieurs adresses, le local
  it("garde seulement le chemin, quelle que soit l'adresse du site lue dans le QR", () => {
    for (const site of [
      "https://autre.exemple.test",
      "http://vdh.exemple.test",
      "https://kairo-git-branche-kairo.vercel.app",
      "http://vdh.localhost:3000",
      "HTTPS://VDH.EXEMPLE.TEST",
    ]) {
      expect(adresseEntreeScannee(`${site}/c/saint-hyacinthe?t=abc`), site).toBe(
        "/c/saint-hyacinthe?t=abc",
      );
    }
  });

  it("refuse un autre chemin, un autre schéma, des paramètres en trop ou mal formés", () => {
    for (const texte of [
      `${ORIGINE}/admin?t=abc`,
      `${ORIGINE}/c/saint-hyacinthe`,
      `${ORIGINE}/c/saint-hyacinthe?t=`,
      `${ORIGINE}/c/saint-hyacinthe?t=abc&redirect=https://autre.exemple.test`,
      `${ORIGINE}/c/saint-hyacinthe?t=abc&t=def`,
      `${ORIGINE}/c/saint-hyacinthe?t=abc&service=pas-un-uuid`,
      `${ORIGINE}/c/saint-hyacinthe?t=a<b`,
      `${ORIGINE}/c/../admin?t=abc`,
      `${ORIGINE}/autre/c/saint-hyacinthe?t=abc`,
      `${ORIGINE}//c/saint-hyacinthe?t=abc`,
      "https://user:pass@vdh.exemple.test/c/saint-hyacinthe?t=abc",
      "https://vdh.exemple.test@autre.exemple.test/c/saint-hyacinthe?t=abc",
      `${ORIGINE}/c/saint-hyacinthe?t=abc#ailleurs`,
      "ftp://vdh.exemple.test/c/saint-hyacinthe?t=abc",
      "//vdh.exemple.test/c/saint-hyacinthe?t=abc",
      "/c/saint-hyacinthe?t=abc",
      "javascript:alert(1)",
      "texte quelconque",
      "",
    ]) {
      expect(adresseEntreeScannee(texte), texte).toBeNull();
    }
  });
});
