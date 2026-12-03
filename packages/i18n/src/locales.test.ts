import { describe, expect, it } from "vitest";
import {
  ACTIVE_LOCALES,
  DEFAULT_LOCALE,
  LOCALES,
  formatLocale,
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

describe("formatLocale (heures et dates comme sur le téléphone)", () => {
  it("un téléphone québécois : fr-CA (« 19 h 00 »)", () => {
    expect(formatLocale("fr", "fr-CA,fr;q=0.9,en;q=0.8")).toBe("fr-CA");
    expect(
      new Intl.DateTimeFormat(formatLocale("fr", "fr-CA"), {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      }).format(new Date("2026-10-25T19:00:00Z")),
    ).toBe("19 h 00");
  });

  it("un téléphone français : fr-FR (« 19:00 »)", () => {
    expect(formatLocale("fr", "fr-FR,fr;q=0.9")).toBe("fr-FR");
  });

  it("le poids q décide, pas l'ordre", () => {
    expect(formatLocale("fr", "fr-FR;q=0.5,fr-CA;q=0.8")).toBe("fr-CA");
  });

  it("une entrée sans région est passée : la suivante de la même langue compte", () => {
    expect(formatLocale("fr", "fr,fr-BE;q=0.9")).toBe("fr-BE");
  });

  it("un téléphone dans une autre langue ne change rien à une page en français", () => {
    expect(formatLocale("fr", "en-US,en;q=0.9")).toBe("fr");
  });

  it("sans en-tête, ou illisible, ou piégé : la langue seule", () => {
    expect(formatLocale("fr", null)).toBe("fr");
    expect(formatLocale("fr", "")).toBe("fr");
    expect(formatLocale("fr", "*")).toBe("fr");
    expect(formatLocale("fr", "fr-CA;q=0")).toBe("fr");
    expect(formatLocale("fr", "fr-<script>,../../x")).toBe("fr");
    expect(formatLocale("fr", "fr-419")).toBe("fr");
    expect(formatLocale("fr", `${"x,".repeat(500)}fr-CA`)).toBe("fr");
  });
});
