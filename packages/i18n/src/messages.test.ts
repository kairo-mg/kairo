import { describe, expect, it, vi } from "vitest";
import { ACTIVE_LOCALES, LOCALES } from "./locales";
import { completeMessages, loadMessages, messageFiles, messageKeys } from "./messages";

const fr = messageFiles.fr;

// Les variables d'un message ICU : « Bonjour {prenom} » -> ["prenom"]. Une variable de plus ou de moins dans une langue
// casserait l'affichage de cette langue.
const variables = (texte: unknown): string[] =>
  typeof texte === "string"
    ? [...texte.matchAll(/\{\s*([A-Za-z0-9_]+)/g)].map((m) => m[1] as string).sort()
    : [];

function valeurDe(arbre: unknown, cle: string): unknown {
  return cle
    .split(".")
    .reduce<unknown>(
      (noeud, partie) => (noeud as Record<string, unknown> | undefined)?.[partie],
      arbre,
    );
}

describe("le français, la référence", () => {
  const cles = messageKeys(fr);

  it("contient des messages", () => {
    expect(cles.length).toBeGreaterThan(0);
  });

  it.each(cles)("%s : un texte non vide, sans espace au début ni à la fin", (cle) => {
    const texte = valeurDe(fr, cle);
    expect(typeof texte).toBe("string");
    expect((texte as string).trim()).toBe(texte);
    expect((texte as string).length).toBeGreaterThan(0);
  });

  it.each(cles)(
    "%s : respecte la convention espace.ecran.element (au moins 3 niveaux, en camelCase)",
    (cle) => {
      const parties = cle.split(".");
      expect(parties.length).toBeGreaterThanOrEqual(3);
      for (const partie of parties) expect(partie).toMatch(/^[a-z][A-Za-z0-9]*$/);
    },
  );
});

describe("parité des langues", () => {
  const clesFr = new Set(messageKeys(fr));

  it.each(LOCALES.filter((langue) => langue !== "fr"))(
    "%s : aucune clé orpheline (toute clé existe en français)",
    (langue) => {
      const orphelines = messageKeys(messageFiles[langue]).filter((cle) => !clesFr.has(cle));
      expect(orphelines).toEqual([]);
    },
  );

  it.each(LOCALES.filter((langue) => langue !== "fr"))(
    "%s : les variables ICU sont les mêmes qu'en français",
    (langue) => {
      for (const cle of messageKeys(messageFiles[langue])) {
        expect({ cle, variables: variables(valeurDe(messageFiles[langue], cle)) }).toEqual({
          cle,
          variables: variables(valeurDe(fr, cle)),
        });
      }
    },
  );

  it.each([...ACTIVE_LOCALES])(
    "%s : une langue ACTIVE contient TOUTES les clés du français",
    (langue) => {
      const presentes = new Set(messageKeys(messageFiles[langue]));
      const manquantes = [...clesFr].filter((cle) => !presentes.has(cle));
      expect(manquantes).toEqual([]);
    },
  );

  it("une langue active ne dépend jamais du repli : loadMessages ne signale rien", () => {
    for (const langue of ACTIVE_LOCALES) {
      const onMissing = vi.fn();
      loadMessages(langue, onMissing);
      expect(onMissing).not.toHaveBeenCalled();
    }
  });
});

describe("completeMessages : le français complète une langue incomplète", () => {
  const base = { a: { titre: "Titre", texte: "Texte {nom}" }, b: { un: "Un" } };

  it("remplace une clé absente par le texte français, et la signale", () => {
    const manquantes: string[] = [];
    const resultat = completeMessages(base, { a: { titre: "Title" }, b: { un: "One" } }, (c) =>
      manquantes.push(c),
    );
    expect(resultat).toEqual({ a: { titre: "Title", texte: "Texte {nom}" }, b: { un: "One" } });
    expect(manquantes).toEqual(["a.texte"]);
  });

  it("une langue vide est entièrement complétée, et toutes les clés sont signalées", () => {
    const manquantes: string[] = [];
    expect(completeMessages(base, {}, (c) => manquantes.push(c))).toEqual(base);
    expect(manquantes).toEqual(["a.titre", "a.texte", "b.un"]);
  });

  it.each([null, undefined, "du texte", 42, [], ["a"]])(
    "une langue qui n'est pas un objet (%j) est entièrement complétée",
    (cible) => {
      expect(completeMessages(base, cible)).toEqual(base);
    },
  );

  it("un texte vide compte comme manquant", () => {
    const manquantes: string[] = [];
    const resultat = completeMessages(
      base,
      { a: { titre: "", texte: "Text" }, b: { un: "One" } },
      (c) => manquantes.push(c),
    );
    expect((resultat as { a: { titre: string } }).a.titre).toBe("Titre");
    expect(manquantes).toEqual(["a.titre"]);
  });

  it("ignore une clé qui n'existe pas en français (elle n'est jamais affichée)", () => {
    const resultat = completeMessages(base, {
      a: { titre: "T", texte: "X", inventee: "Y" },
      c: { z: "Z" },
    });
    expect(messageKeys(resultat)).toEqual(["a.titre", "a.texte", "b.un"]);
  });

  it("ne modifie aucun des deux arbres reçus", () => {
    const cible = { a: { titre: "Title" } };
    const copieBase = JSON.stringify(base);
    const copieCible = JSON.stringify(cible);
    completeMessages(base, cible);
    expect(JSON.stringify(base)).toBe(copieBase);
    expect(JSON.stringify(cible)).toBe(copieCible);
  });

  it("ne se laisse pas polluer par des clés dangereuses", () => {
    const piegee = JSON.parse(
      '{"__proto__": {"polluee": true}, "constructor": {"prototype": {"polluee": true}}, "a": {"titre": "T"}}',
    );
    const resultat = completeMessages({ a: { titre: "Titre" } }, piegee) as Record<string, unknown>;
    expect(({} as Record<string, unknown>).polluee).toBeUndefined();
    expect(resultat.polluee).toBeUndefined();
    expect(Object.keys(resultat)).toEqual(["a"]);
  });
});

describe("completeMessages : clés dangereuses dans le fichier de BASE", () => {
  it("une clé « __proto__ » du fichier de base n'est jamais recopiée (elle changerait le prototype du résultat)", () => {
    const base = JSON.parse('{"__proto__": {"x": "1"}, "a": {"titre": "Titre"}}');
    const resultat = completeMessages(base, { a: { titre: "Title" } }) as Record<string, unknown>;
    expect(Object.getPrototypeOf(resultat)).toBe(Object.prototype);
    expect(Object.keys(resultat)).toEqual(["a"]);
    expect(Object.hasOwn(resultat, "__proto__")).toBe(false);
  });

  it("« constructor » et « prototype » non plus", () => {
    const base = JSON.parse(
      '{"constructor": {"a": "1"}, "prototype": {"b": "2"}, "ok": {"c": "3"}}',
    );
    const resultat = completeMessages(base, {}) as Record<string, unknown>;
    expect(Object.keys(resultat)).toEqual(["ok"]);
  });
});

describe("loadMessages", () => {
  it("le français est renvoyé tel quel", () => {
    expect(loadMessages("fr")).toBe(fr);
  });

  it.each(["en", "es"] as const)(
    "%s (structure vide) : tout vient du français, et chaque clé est signalée",
    (langue) => {
      const manquantes: string[] = [];
      const messages = loadMessages(langue, (cle) => manquantes.push(cle));
      expect(messages).toEqual(fr);
      expect(manquantes.sort()).toEqual(messageKeys(fr).sort());
    },
  );

  it("ne plante jamais si on ne demande pas les signalements", () => {
    expect(() => loadMessages("en")).not.toThrow();
  });
});

describe("messageKeys", () => {
  it("aplatit un arbre en clés pointées", () => {
    expect(messageKeys({ a: { b: "x", c: { d: "y" } }, e: "z" })).toEqual(["a.b", "a.c.d", "e"]);
  });

  it("un arbre vide n'a aucune clé", () => {
    expect(messageKeys({})).toEqual([]);
    expect(messageKeys(null)).toEqual([]);
  });
});
