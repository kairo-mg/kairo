import { describe, expect, it } from "vitest";
import { CONSENT_VERSION, ageAu, etapeIdentiteSchema, inscriptionSchema } from "./inscription";

// V03-02, V03-04 · Les étapes de l'inscription : le même schéma dans le formulaire et sur le serveur.
const IDENTITE = {
  prenom: " Grâce ",
  nom: "Koffi",
  sexe: "female",
  contact: "Grace.K@Exemple.Test",
  naissance: "1990-04-12",
  connu: "friend",
  autreEglise: "none",
};
const CONSENTEMENT = { consentement: "oui", version: CONSENT_VERSION };

describe("étape « Votre fiche »", () => {
  it("valide : courriel en minuscules à la fin, espaces retirés", () => {
    expect(inscriptionSchema.parse({ identite: IDENTITE, consentement: CONSENTEMENT })).toEqual({
      prenom: "Grâce",
      nom: "Koffi",
      sexe: "female",
      email: "grace.k@exemple.test",
      telephone: null,
      naissance: "1990-04-12",
      connu: "friend",
      statut: "newcomer",
      consentVersion: "v1",
    });
  });
  it("un téléphone à la place du courriel", () => {
    const r = inscriptionSchema.parse({
      identite: { ...IDENTITE, contact: "(450) 555-0142", naissance: "" },
      consentement: CONSENTEMENT,
    });
    expect(r).toMatchObject({ email: null, telephone: "(450) 555-0142", naissance: null });
  });
  it("de passage : visiteur ; « faire de cette église mon église » : nouveau venu", () => {
    const passage = {
      identite: { ...IDENTITE, autreEglise: "passing" },
      consentement: CONSENTEMENT,
    };
    expect(inscriptionSchema.parse(passage).statut).toBe("visitor");
    const rejoindre = {
      identite: { ...IDENTITE, autreEglise: "joining" },
      consentement: CONSENTEMENT,
    };
    expect(inscriptionSchema.parse(rejoindre).statut).toBe("newcomer");
  });
  it.each([
    ["un courriel mal formé", { contact: "grace@" }, "contact"],
    ["un téléphone trop court", { contact: "123" }, "contact"],
    [
      "un enfant de moins de 14 ans (un parent l'inscrit)",
      { naissance: new Date(Date.now() - 10 * 365.25 * 86400e3).toISOString().slice(0, 10) },
      "mineur",
    ],
    ["une naissance dans le futur", { naissance: "2999-01-01" }, "naissance"],
    ["sans sexe", { sexe: "" }, undefined],
  ])("%s : refusé", (_cas, modif, message) => {
    const r = etapeIdentiteSchema.safeParse({ ...IDENTITE, ...modif });
    expect(r.success).toBe(false);
    if (message && !r.success) expect(r.error.issues.map((i) => i.message)).toContain(message);
  });
});

describe("étape « Vos données » (consentement)", () => {
  it.each([
    ["sans case cochée", { consentement: "non", version: CONSENT_VERSION }],
    ["une ancienne version du texte", { consentement: "oui", version: "v0" }],
  ])("%s : refusé, rien n'est créé", (_cas, consentement) => {
    expect(inscriptionSchema.safeParse({ identite: IDENTITE, consentement }).success).toBe(false);
  });
});

describe("ageAu", () => {
  it("en années révolues", () => {
    expect(ageAu("2012-11-20", new Date("2026-11-20T12:00:00Z"))).toBe(14);
    expect(ageAu("2012-11-21", new Date("2026-11-20T12:00:00Z"))).toBe(13);
  });
});
