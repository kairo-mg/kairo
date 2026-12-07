import { describe, expect, it } from "vitest";
import { hashInvitationToken } from "../../packages/core/src/invitations.ts";
import {
  empreinteJeton,
  genererJeton,
  lienInvitation,
  lireArguments,
  messageErreurBase,
  nomDeCible,
  origineInvitation,
} from "./ouvrir-eglise.mjs";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const inviter = [
  "inviter-super-admin",
  "--eglise",
  EGLISE,
  "--courriel",
  " Premier.Admin@Exemple.test ",
  "--prenom",
  "Prénom",
  "--nom",
  "Nom",
  "--adresse",
  "https://vdh.exemple.test",
];

describe("lireArguments", () => {
  it("lit une invitation du premier super admin (courriel en minuscules, adresse réduite à l'origine)", () => {
    expect(lireArguments(inviter)).toEqual({
      action: "inviter-super-admin",
      eglise: EGLISE,
      courriel: "premier.admin@exemple.test",
      prenom: "Prénom",
      nom: "Nom",
      adresse: "https://vdh.exemple.test",
    });
  });

  it("lit la nomination du premier pasteur principal", () => {
    expect(
      lireArguments([
        "nommer-pasteur-principal",
        "--eglise",
        EGLISE,
        "--courriel",
        "pasteur@exemple.test",
      ]),
    ).toEqual({
      action: "nommer-pasteur-principal",
      eglise: EGLISE,
      courriel: "pasteur@exemple.test",
    });
  });

  it("refuse une action inconnue, un argument manquant, répété, inattendu ou mal formé", () => {
    for (const argv of [
      ["supprimer", "--eglise", EGLISE],
      ["nommer-pasteur-principal", "--eglise", EGLISE],
      [
        "nommer-pasteur-principal",
        "--eglise",
        EGLISE,
        "--eglise",
        EGLISE,
        "--courriel",
        "a@b.test",
      ],
      [
        "nommer-pasteur-principal",
        "--eglise",
        EGLISE,
        "--courriel",
        "a@b.test",
        "--role",
        "pastor",
      ],
      ["nommer-pasteur-principal", "--eglise", "--courriel", "a@b.test"],
      ["nommer-pasteur-principal", "eglise", EGLISE, "--courriel", "a@b.test"],
      ["nommer-pasteur-principal", "--eglise", "pas-un-uuid", "--courriel", "a@b.test"],
      ["nommer-pasteur-principal", "--eglise", EGLISE, "--courriel", "pas un courriel"],
      [...inviter.slice(0, 7), "--nom", "x".repeat(101), "--adresse", "https://vdh.exemple.test"],
    ]) {
      expect(lireArguments(argv), argv.join(" ")).toHaveProperty("erreur");
    }
  });

  it("ne recopie jamais une valeur saisie dans l'erreur", () => {
    const resultat = lireArguments([
      "nommer-pasteur-principal",
      "--eglise",
      EGLISE,
      "--courriel",
      "secret@@x",
    ]);
    expect(JSON.stringify(resultat)).not.toContain("secret");
  });
});

describe("origineInvitation", () => {
  it("accepte https, et http seulement pour localhost", () => {
    expect(origineInvitation("https://vdh.exemple.test/")).toBe("https://vdh.exemple.test");
    expect(origineInvitation("http://vdh.localhost:3000")).toBe("http://vdh.localhost:3000");
  });

  it("refuse http distant, un chemin, des paramètres, des identifiants ou un autre schéma", () => {
    for (const texte of [
      "http://vdh.exemple.test",
      "https://vdh.exemple.test/admin",
      "https://vdh.exemple.test/?x=1",
      "https://vdh.exemple.test/#x",
      "https://user:pass@vdh.exemple.test",
      "javascript:alert(1)",
      "vdh.exemple.test",
    ]) {
      expect(origineInvitation(texte), texte).toBeNull();
    }
  });
});

describe("jeton et lien", () => {
  it("donne un jeton de 32 octets en base64url, différent à chaque fois", () => {
    const a = genererJeton();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(genererJeton()).not.toBe(a);
  });

  it("calcule la même empreinte que l'application (packages/core)", async () => {
    const jeton = genererJeton();
    expect(empreinteJeton(jeton)).toBe(await hashInvitationToken(jeton));
  });

  it("construit le lien de la page d'activation", () => {
    expect(lienInvitation("https://vdh.exemple.test", "abc")).toBe(
      "https://vdh.exemple.test/admin/invitation?jeton=abc",
    );
  });
});

describe("nomDeCible et messageErreurBase", () => {
  it("nomme la base locale « local » et une base distante par son hôte", () => {
    expect(nomDeCible("http://127.0.0.1:54321")).toBe("local");
    expect(nomDeCible("https://abcd.supabase.co")).toBe("abcd.supabase.co");
  });

  it("traduit les refus de la base sans rien de la requête", () => {
    expect(
      messageErreurBase(409, { code: "23505", message: "Cette église a déjà un super admin" }),
    ).toBe("Refusé par la base : Cette église a déjà un super admin");
    expect(messageErreurBase(401, null)).toMatch(/Clé refusée/);
    expect(messageErreurBase(500, { code: "XX000" })).toBe("Erreur de la base (HTTP 500, XX000).");
  });
});
