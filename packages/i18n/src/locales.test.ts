import { describe, expect, it } from "vitest";
import {
  ACTIVE_LOCALES,
  DEFAULT_LOCALE,
  LOCALES,
  isActiveLocale,
  isLocale,
  resolveLocale,
} from "./locales";

describe("listes de langues", () => {
  it("les langues prévues sont fr, en et es", () => {
    expect([...LOCALES]).toEqual(["fr", "en", "es"]);
  });

  it("le français est la langue par défaut et il est actif", () => {
    expect(DEFAULT_LOCALE).toBe("fr");
    expect(ACTIVE_LOCALES).toContain(DEFAULT_LOCALE);
  });

  it("toute langue active est prévue", () => {
    for (const langue of ACTIVE_LOCALES) expect(LOCALES).toContain(langue);
  });

  it("au pilote, seul le français est actif (en et es ont leur structure, vide)", () => {
    expect([...ACTIVE_LOCALES]).toEqual(["fr"]);
  });
});

describe("isLocale", () => {
  it.each(["fr", "en", "es"])("accepte %s", (valeur) => {
    expect(isLocale(valeur)).toBe(true);
  });

  it.each([
    ["des majuscules", "FR"],
    ["un espace", " fr"],
    ["un espace final", "fr "],
    ["une variante régionale", "fr-CA"],
    ["un chemin qui remonte", "../fr"],
    ["une clé d'objet qui polluerait", "__proto__"],
    ["constructor", "constructor"],
    ["toString", "toString"],
    ["vide", ""],
    ["une langue inconnue", "de"],
    ["une extension de fichier", "fr.json"],
    ["un octet nul", "fr\u0000"],
    ["un retour à la ligne", "fr\n"],
  ])("refuse %s", (_nom, valeur) => {
    expect(isLocale(valeur)).toBe(false);
  });

  it.each([null, undefined, 42, true, {}, [], ["fr"], { toString: () => "fr" }])(
    "refuse ce qui n'est pas du texte : %j",
    (valeur) => {
      expect(isLocale(valeur)).toBe(false);
    },
  );
});

describe("isActiveLocale", () => {
  it("fr est active, en et es sont prévues mais pas actives", () => {
    expect(isActiveLocale("fr")).toBe(true);
    expect(isActiveLocale("en")).toBe(false);
    expect(isActiveLocale("es")).toBe(false);
  });
});

describe("resolveLocale : la langue à AFFICHER", () => {
  it("une langue active est conservée", () => {
    expect(resolveLocale("fr")).toBe("fr");
  });

  it.each(["en", "es"])("%s, prévue mais pas encore active : retombe en français", (langue) => {
    expect(resolveLocale(langue)).toBe("fr");
  });

  it.each([null, undefined, "", "de", "FR", "fr-CA", "__proto__", "../en", 42, {}])(
    "une valeur inattendue (%j) donne le français",
    (valeur) => {
      expect(resolveLocale(valeur)).toBe("fr");
    },
  );
});
