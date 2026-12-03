import { describe, expect, it } from "vitest";
import { agendaFideleSchema, egliseFideleSchema, moiFideleSchema } from "./ecrans-fidele";

// Lot P2 (suite) · Les formes rendues par fidele_agenda, fidele_moi et fidele_eglise : complètes, minimales (sans
// église), et refusées si elles changent. Données fictives.
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const ID = "a7200000-0000-4000-8000-000000000001";
const GROUPE = "d1000000-0000-4000-8000-000000000003";

describe("agendaFideleSchema", () => {
  const complet = {
    church: { id: EGLISE, timezone: "America/Toronto" },
    agenda: true,
    services: [
      {
        id: ID,
        title: "Culte fictif",
        starts_at: "2026-12-06T15:00:00+00:00",
        ends_at: "2026-12-06T17:00:00+00:00",
        location: "Salle",
        audience: "tribe",
        audience_id: GROUPE,
        group_name: "Tribu 3",
      },
    ],
  };

  it("accepte un agenda complet", () => {
    expect(agendaFideleSchema.parse(complet)).toEqual(complet);
  });

  it("accepte un agenda sans église ni programme", () => {
    expect(
      agendaFideleSchema.safeParse({ church: null, agenda: false, services: [] }).success,
    ).toBe(true);
  });

  it.each([
    ["un public inconnu", { ...complet.services[0], audience: "personne" }],
    ["un identifiant invalide", { ...complet.services[0], id: "pas-un-uuid" }],
    ["une date manquante", { ...complet.services[0], starts_at: "" }],
  ])("refuse %s", (_nom, programme) => {
    expect(agendaFideleSchema.safeParse({ ...complet, services: [programme] }).success).toBe(false);
  });

  it("refuse plus de 300 programmes", () => {
    const trop = Array.from({ length: 301 }, () => complet.services[0]);
    expect(agendaFideleSchema.safeParse({ ...complet, services: trop }).success).toBe(false);
  });
});

describe("moiFideleSchema", () => {
  const complet = {
    church_id: EGLISE,
    member_card: {
      first_name: "Lecteur",
      last_name: "Test",
      status: "member",
      tribe_name: null,
      joined_at: "2026-01-10T15:00:00+00:00",
      church_name: "Église fictive",
      timezone: "America/Toronto",
    },
    email_preferences: [
      {
        church_id: EGLISE,
        church_name: "Église fictive",
        email_announcements: true,
        has_email: true,
      },
    ],
    absence_churches: [
      { church_id: EGLISE, membership_id: ID, name: "Église fictive", timezone: "America/Toronto" },
    ],
  };

  it("accepte un écran complet", () => {
    expect(moiFideleSchema.parse(complet)).toEqual(complet);
  });

  it("accepte un écran sans église (pas de carte)", () => {
    expect(
      moiFideleSchema.safeParse({
        church_id: null,
        member_card: null,
        email_preferences: [],
        absence_churches: [],
      }).success,
    ).toBe(true);
  });

  it("refuse un statut inconnu sur la carte", () => {
    expect(
      moiFideleSchema.safeParse({
        ...complet,
        member_card: { ...complet.member_card, status: "pasteur-supreme" },
      }).success,
    ).toBe(false);
  });

  it("refuse une préférence sans consentement explicite", () => {
    expect(
      moiFideleSchema.safeParse({
        ...complet,
        email_preferences: [{ church_id: EGLISE, church_name: "Église fictive", has_email: true }],
      }).success,
    ).toBe(false);
  });
});

describe("egliseFideleSchema", () => {
  it("accepte des départements, avec ou sans adhésion", () => {
    const ecran = {
      church_id: EGLISE,
      departments: [
        { id: ID, name: "Accueil (fictif)", status: null },
        { id: GROUPE, name: "Chantres (fictif)", status: "pending" },
      ],
    };
    expect(egliseFideleSchema.parse(ecran)).toEqual(ecran);
  });

  it("accepte un écran sans église", () => {
    expect(egliseFideleSchema.safeParse({ church_id: null, departments: [] }).success).toBe(true);
  });

  // Lot D2b
  it("accepte la carte « Ma tribu » et, par groupe, le responsable et le nombre de membres", () => {
    const ecran = {
      church_id: EGLISE,
      tribe: { id: GROUPE, name: "Tribu 1", leader: "Paul K.", members: 28 },
      departments: [{ id: ID, name: "Accueil (fictif)", status: null, leader: null, members: 0 }],
    };
    expect(egliseFideleSchema.parse(ecran)).toEqual(ecran);
    expect(egliseFideleSchema.safeParse({ ...ecran, tribe: null }).success).toBe(true);
  });

  // Socle de la planche
  it("accepte l'icône d'un département et le lien WhatsApp de la tribu, et refuse les autres valeurs", () => {
    const ecran = {
      church_id: EGLISE,
      tribe: {
        id: GROUPE,
        name: "Tribu Est",
        leader: "Paul K.",
        members: 28,
        whatsapp: "https://chat.whatsapp.com/AbCdEfGhIj12345",
      },
      departments: [
        { id: ID, name: "Louange", status: "active", icon: "music", leader: null, members: 18 },
      ],
    };
    expect(egliseFideleSchema.parse(ecran)).toEqual(ecran);
    expect(
      egliseFideleSchema.safeParse({
        ...ecran,
        tribe: { ...ecran.tribe, whatsapp: "https://exemple.test/x" },
      }).success,
    ).toBe(false);
    expect(
      egliseFideleSchema.safeParse({
        ...ecran,
        departments: [{ ...ecran.departments[0], icon: "guitare" }],
      }).success,
    ).toBe(false);
  });

  it("refuse un nombre de membres négatif ou non entier", () => {
    for (const members of [-1, 2.5]) {
      expect(
        egliseFideleSchema.safeParse({
          church_id: EGLISE,
          departments: [{ id: ID, name: "Accueil (fictif)", status: null, members }],
        }).success,
      ).toBe(false);
    }
  });

  it("refuse un statut d'adhésion qui ne doit jamais paraître (départ, refus)", () => {
    expect(
      egliseFideleSchema.safeParse({
        church_id: EGLISE,
        departments: [{ id: ID, name: "Accueil (fictif)", status: "left" }],
      }).success,
    ).toBe(false);
  });
});
