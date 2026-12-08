import { describe, expect, it } from "vitest";
import { isLocalHost, normalizeHost, originFromHost } from "./host";

describe("normalizeHost", () => {
  it("laisse un domaine propre tel quel", () => {
    expect(normalizeHost("vdh.localhost")).toBe("vdh.localhost");
  });

  it("passe en minuscules", () => {
    expect(normalizeHost("VDH.LocalHost")).toBe("vdh.localhost");
  });

  it("retire le port", () => {
    expect(normalizeHost("vdh.localhost:3000")).toBe("vdh.localhost");
  });

  it("retire le point final, avec ou sans port", () => {
    expect(normalizeHost("vdh.localhost.")).toBe("vdh.localhost");
    expect(normalizeHost("vdh.localhost.:3000")).toBe("vdh.localhost");
  });

  it("retire les espaces autour", () => {
    expect(normalizeHost("  vdh.localhost  ")).toBe("vdh.localhost");
  });

  it("accepte un domaine en punycode (domaine accentué)", () => {
    expect(normalizeHost("xn--glise-test-n2a.example")).toBe("xn--glise-test-n2a.example");
  });

  it.each([
    ["vide", ""],
    ["espaces seulement", "   "],
    ["espace au milieu", "vdh .localhost"],
    ["IPv6", "[::1]:3000"],
    ["port sans domaine", ":3000"],
    ["port vide", "vdh.localhost:"],
    ["port non numérique", "vdh.localhost:abc"],
    ["chemin", "vdh.localhost/../admin"],
    ["identifiants", "user@vdh.localhost"],
    ["tiret au début", "-vdh.localhost"],
    ["point au début", ".vdh.localhost"],
    ["underscore", "vdh_test.localhost"],
    ["domaine accentué", "église.example"],
    ["emoji", "vdh😀.localhost"],
    ["signe Kelvin, qui deviendrait un « k » ASCII en minuscules", "Kairo.localhost"],
    ["espace insécable", "vdh.localhost "],
    ["trop long", `${"a".repeat(254)}.com`],
    ["bien trop long", "a".repeat(5000)],
    ["retour à la ligne", "vdh.localhost\nx"],
    ["octet nul", "vdh.localhost\u0000"],
  ])("refuse : %s", (_nom, valeur) => {
    expect(normalizeHost(valeur)).toBeNull();
  });

  it.each([
    ["nul", null],
    ["indéfini", undefined],
    ["nombre", 42],
    ["objet", { host: "vdh.localhost" }],
    ["liste", ["vdh.localhost"]],
  ])("refuse une valeur qui n'est pas du texte : %s", (_nom, valeur) => {
    expect(normalizeHost(valeur)).toBeNull();
  });
});

describe("isLocalHost (cookies Secure partout sauf en local)", () => {
  it.each([
    "localhost",
    "localhost:3000",
    "vdh.localhost:3000",
    "eglise-test.localhost",
    "127.0.0.1:3000",
    "VDH.LOCALHOST:3000",
  ])("%s est locale", (hote) => {
    expect(isLocalHost(hote)).toBe(true);
  });

  it.each([
    "vdh.kairo.app",
    "localhost.evil.com",
    "vdh.localhost.evil.com",
    "kairo-abc.vercel.app",
    "127.0.0.2",
    "",
    null,
    undefined,
    "loca lhost",
  ])("%j n'est pas locale : le cookie reste Secure", (hote) => {
    expect(isLocalHost(hote)).toBe(false);
  });
});

describe("originFromHost (lien de retour du courriel de connexion)", () => {
  it.each([
    ["vdh.kairo.app", "https://vdh.kairo.app"],
    ["VDH.Kairo.App", "https://vdh.kairo.app"],
    ["vdh.kairo.app:8443", "https://vdh.kairo.app"],
    ["vdh.localhost:3000", "http://vdh.localhost:3000"],
    ["localhost", "http://localhost"],
  ])("%s -> %s", (hote, origine) => {
    expect(originFromHost(hote)).toBe(origine);
  });

  it.each(["", null, "vdh.kairo.app/chemin", "vdh kairo.app", "évil.com", "a@b.com"])(
    "refuse %j",
    (hote) => {
      expect(originFromHost(hote)).toBeNull();
    },
  );
});
