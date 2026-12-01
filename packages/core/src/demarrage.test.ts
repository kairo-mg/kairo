import { describe, expect, it } from "vitest";
import { demarrageSchema, etapesDemarrage, type Demarrage } from "./demarrage";

// V07-11 · La liste du démarrage, calculée à partir de ce que rend church_onboarding. Données fictives.
const NEUVE: Demarrage = {
  branding: false,
  schedules: 0,
  donation_categories: 0,
  tribes: 0,
  departments: 0,
  invitations: { total: 0, activated: 0 },
  qr_checkins: 0,
  training: { opened: false, team: 0 },
  attendances: 0,
};
const PRETE: Demarrage = {
  branding: true,
  schedules: 2,
  donation_categories: 4,
  tribes: 3,
  departments: 5,
  invitations: { total: 6, activated: 6 },
  qr_checkins: 12,
  training: { opened: true, team: 3 },
  attendances: 40,
};
const faites = (e: Demarrage) =>
  etapesDemarrage(e)
    .filter((x) => x.fait)
    .map((x) => x.cle);

describe("etapesDemarrage", () => {
  it("une église neuve : huit étapes, aucune faite, dans l'ordre de la planche", () => {
    expect(etapesDemarrage(NEUVE).map((x) => x.cle)).toEqual([
      "identite",
      "cultes",
      "dons",
      "groupes",
      "responsables",
      "qr",
      "formation",
      "premierCulte",
    ]);
    expect(faites(NEUVE)).toEqual([]);
  });

  it("une église prête : tout est fait", () => {
    expect(faites(PRETE)).toHaveLength(8);
  });

  it("module Dons inactif : pas d'étape « catégories de dons »", () => {
    expect(
      etapesDemarrage({ ...PRETE, donation_categories: null }).map((x) => x.cle),
    ).not.toContain("dons");
  });

  it("les groupes : il faut des tribus ET des départements", () => {
    expect(faites({ ...NEUVE, tribes: 3 })).not.toContain("groupes");
    expect(faites({ ...NEUVE, tribes: 3, departments: 1 })).toContain("groupes");
  });

  it("les responsables : tous ceux invités ont activé leur compte, et au moins un invité", () => {
    expect(faites({ ...NEUVE, invitations: { total: 6, activated: 4 } })).not.toContain(
      "responsables",
    );
    expect(faites({ ...NEUVE, invitations: { total: 0, activated: 0 } })).not.toContain(
      "responsables",
    );
    const etape = etapesDemarrage({ ...NEUVE, invitations: { total: 6, activated: 4 } }).find(
      (x) => x.cle === "responsables",
    );
    expect(etape?.valeurs).toEqual({ actives: 4, total: 6 });
    expect(etape?.action).toEqual({ href: "/admin/invitations", cle: "relancer" });
    // Personne d'invité encore : on invite, on ne relance pas
    expect(etapesDemarrage(NEUVE).find((x) => x.cle === "responsables")?.action?.cle).toBe(
      "inviter",
    );
  });

  it("la formation : ouverte ET une équipe (au moins une personne de plus que le super admin)", () => {
    expect(faites({ ...NEUVE, training: { opened: true, team: 1 } })).not.toContain("formation");
    expect(faites({ ...NEUVE, training: { opened: true, team: 2 } })).toContain("formation");
    const etape = etapesDemarrage({ ...NEUVE, training: { opened: true, team: 3 } }).find(
      (x) => x.cle === "formation",
    );
    expect(etape?.valeurs).toEqual({ equipe: 2, ouverte: 1 });
  });

  it("l'identité visuelle vient de Kaïro : aucune action dans l'église", () => {
    expect(etapesDemarrage(NEUVE)[0]?.action).toBeNull();
  });
});

describe("demarrageSchema", () => {
  it("accepte la forme rendue par la base", () => {
    expect(demarrageSchema.parse(PRETE)).toEqual(PRETE);
  });

  it("refuse un nombre négatif ou une étape manquante", () => {
    expect(demarrageSchema.safeParse({ ...PRETE, tribes: -1 }).success).toBe(false);
    const incomplet: Partial<Demarrage> = { ...PRETE };
    delete incomplet.attendances;
    expect(demarrageSchema.safeParse(incomplet).success).toBe(false);
  });
});
