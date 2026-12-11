import { describe, expect, it } from "vitest";
import { lireArguments } from "./ouvrir-eglise.mjs";
import { avisRemplacement, dateLisible, preparerEnvoi } from "./remplacement-urgence.mjs";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const DEMANDE = "1e000000-0000-4000-8000-000000000001";
const CONTACT = "2e000000-0000-4000-8000-000000000001";

const demander = [
  "demander-remplacement",
  "--eglise",
  EGLISE,
  "--role",
  "pasteur-principal",
  "--sortant",
  " Pasteur@Exemple.test ",
  "--entrant",
  "adjoint@exemple.test",
  "--motif",
  "Le pasteur est injoignable depuis un mois",
  "--operateur",
  "Opérateur A",
];

describe("lireArguments : remplacement d'urgence", () => {
  it("lit une demande (rôle traduit pour la base, courriels en minuscules)", () => {
    expect(lireArguments(demander)).toEqual({
      action: "demander-remplacement",
      eglise: EGLISE,
      role: "principal_pastor",
      sortant: "pasteur@exemple.test",
      entrant: "adjoint@exemple.test",
      motif: "Le pasteur est injoignable depuis un mois",
      operateur: "Opérateur A",
    });
  });

  it("lit une confirmation, une annulation, une application, l'état et les contacts", () => {
    expect(
      lireArguments([
        "confirmer-remplacement",
        "--demande",
        DEMANDE,
        "--contact",
        CONTACT,
        "--canal",
        "telephone",
        "--operateur",
        "Opérateur B",
      ]),
    ).toEqual({
      action: "confirmer-remplacement",
      demande: DEMANDE,
      contact: CONTACT,
      canal: "telephone",
      operateur: "Opérateur B",
    });
    expect(
      lireArguments([
        "annuler-remplacement",
        "--demande",
        DEMANDE,
        "--motif",
        "Joint",
        "--operateur",
        "A1",
      ]),
    ).toMatchObject({ action: "annuler-remplacement", motif: "Joint" });
    expect(
      lireArguments(["appliquer-remplacement", "--demande", DEMANDE, "--operateur", "Opérateur B"]),
    ).toMatchObject({ action: "appliquer-remplacement", demande: DEMANDE });
    expect(lireArguments(["etat-urgence", "--eglise", EGLISE])).toEqual({
      action: "etat-urgence",
      eglise: EGLISE,
    });
    expect(
      lireArguments([
        "ajouter-contact-confiance",
        "--eglise",
        EGLISE,
        "--courriel",
        "ancien@exemple.test",
        "--note",
        "Ancien, conseil de l'église",
        "--operateur",
        "Opérateur A",
      ]),
    ).toMatchObject({ action: "ajouter-contact-confiance", note: "Ancien, conseil de l'église" });
    expect(
      lireArguments([
        "retirer-contact-confiance",
        "--contact",
        CONTACT,
        "--operateur",
        "Opérateur A",
      ]),
    ).toMatchObject({ action: "retirer-contact-confiance", contact: CONTACT });
  });

  it("refuse le courriel comme canal, un rôle inconnu, un motif trop court, la même personne, un argument manquant", () => {
    const remplacer = (cle, valeur) => {
      const copie = [...demander];
      copie[copie.indexOf(`--${cle}`) + 1] = valeur;
      return copie;
    };
    for (const argv of [
      [
        "confirmer-remplacement",
        "--demande",
        DEMANDE,
        "--contact",
        CONTACT,
        "--canal",
        "courriel",
        "--operateur",
        "B1",
      ],
      remplacer("role", "tresorier"),
      remplacer("motif", "Urgent"),
      remplacer("entrant", "pasteur@exemple.test"),
      remplacer("eglise", "pas-un-uuid"),
      remplacer("operateur", "B"),
      demander.slice(0, -2),
      ["appliquer-remplacement", "--demande", DEMANDE],
      ["etat-urgence", "--eglise", EGLISE, "--operateur", "Opérateur A"],
    ]) {
      expect(lireArguments(argv), argv.join(" ")).toHaveProperty("erreur");
    }
  });

  it("ne recopie jamais une valeur saisie dans l'erreur", () => {
    const resultat = lireArguments(["etat-urgence", "--eglise", "secret-pas-uuid"]);
    expect(JSON.stringify(resultat)).not.toContain("secret");
  });
});

describe("avisRemplacement", () => {
  const details = {
    role: "principal_pastor",
    sortant: "Paul Pasteur",
    entrant: "Anne Adjointe",
    applicableLe: "14 décembre 2026 à 10 h 00",
    prenom: "Marie",
  };

  it("annonce la demande : la date, la confirmation par un contact, et comment l'arrêter", () => {
    const avis = avisRemplacement({ etape: "demande", ...details });
    expect(avis.subject).toBe("Demande de remplacement du pasteur principal de votre église");
    expect(avis.text).toContain("Bonjour Marie,");
    expect(avis.text).toContain("Rien ne change avant le 14 décembre 2026 à 10 h 00");
    expect(avis.text).toContain("contact de confiance");
    expect(avis.text).toContain("la demande sera annulée");
  });

  it("annonce l'annulation, puis l'application (avec les accès à revoir pour un pasteur principal)", () => {
    expect(avisRemplacement({ etape: "annulation", ...details }).text).toContain("Rien n'a changé");
    const applique = avisRemplacement({ etape: "application", ...details });
    expect(applique.text).toContain("Anne Adjointe est maintenant pasteur principal");
    expect(applique.text).toContain("Accès particuliers");
    expect(
      avisRemplacement({ etape: "application", ...details, role: "super_admin" }).text,
    ).not.toContain("Accès particuliers");
  });
});

describe("dateLisible", () => {
  it("écrit la date en français, dans le fuseau de l'église", () => {
    expect(dateLisible("2026-12-14T15:00:00Z")).toBe("14 décembre 2026 à 10 h 00");
  });
});

describe("preparerEnvoi", () => {
  it("refuse avant toute action si l'église ne peut pas être avertie", () => {
    expect(preparerEnvoi({}, undefined)).toHaveProperty("erreur");
    expect(preparerEnvoi({ RESEND_API_KEY: "cle" }, undefined)).toHaveProperty("erreur");
    expect(preparerEnvoi({}, "https://mailpit.exemple.test")).toHaveProperty("erreur");
  });

  it("envoie par Resend sans recopier la clé ailleurs que dans l'en-tête", async () => {
    const appels = [];
    const { envoi } = preparerEnvoi(
      { RESEND_API_KEY: "cle-secrete", EMAIL_FROM: "Kaïro <avis@exemple.test>" },
      undefined,
      async (url, init) => {
        appels.push({ url, init });
        return { ok: true, status: 200 };
      },
    );
    expect(await envoi({ to: "marie@exemple.test", subject: "Objet", text: "Texte" })).toBe(true);
    expect(appels[0].url).toBe("https://api.resend.com/emails");
    expect(appels[0].init.headers.Authorization).toBe("Bearer cle-secrete");
    expect(JSON.parse(appels[0].init.body)).toEqual({
      from: "Kaïro <avis@exemple.test>",
      to: ["marie@exemple.test"],
      subject: "Objet",
      text: "Texte",
    });
  });

  it("envoie par Mailpit seulement en local, et dit quand un envoi est refusé", async () => {
    const { envoi } = preparerEnvoi({}, "http://127.0.0.1:54324", async (url) => ({
      ok: url === "http://127.0.0.1:54324/api/v1/send",
      status: 200,
    }));
    expect(await envoi({ to: "a@b.test", subject: "s", text: "t" })).toBe(true);
    const refuse = preparerEnvoi({}, "http://localhost:54324", async () => ({
      ok: false,
      status: 500,
    }));
    expect(await refuse.envoi({ to: "a@b.test", subject: "s", text: "t" })).toBe(false);
  });
});
