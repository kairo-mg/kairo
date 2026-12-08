import { describe, expect, it } from "vitest";
import { contexteAdminSchema, ficheAdminSchema, tableauDeBordSchema } from "./ecrans-admin";

// Lot P6 · Les formes rendues par admin_context et admin_dashboard : complètes, minimales, et refusées si elles changent.
// Données fictives.
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const AUTRE = "0c000000-0000-4000-8000-000000000003";
const PERSONNE = "ad000000-0000-4000-8000-000000000002";
const TRIBU = "d1000000-0000-4000-8000-000000000003";
const TYPE = "a7000030-0000-4000-8000-00000000000a";
const CATEGORIE = "d0c00013-0000-4000-8000-000000000002";

describe("contexteAdminSchema", () => {
  const complet = {
    session_active: true,
    churches: [
      { id: EGLISE, name: "Église fictive", timezone: "America/Toronto", is_super_admin: true },
    ],
    active_church_id: EGLISE,
    person: { id: PERSONNE, first_name: "Paul", last_name: "Test" },
    roles: ["pastor", "super_admin"],
    is_principal_pastor: true,
    modules: ["presences", "agenda"],
    sensitive_notes: false,
  };

  it("accepte un contexte complet", () => {
    expect(contexteAdminSchema.parse(complet)).toEqual(complet);
  });

  it("accepte une session déconnectée à distance (les églises seulement)", () => {
    const deconnecte = {
      ...complet,
      session_active: false,
      active_church_id: null,
      person: null,
      roles: [],
      is_principal_pastor: false,
      modules: [],
      sensitive_notes: false,
    };
    expect(contexteAdminSchema.parse(deconnecte)).toEqual(deconnecte);
  });

  it("refuse une église active qui n'est pas administrée", () => {
    expect(contexteAdminSchema.safeParse({ ...complet, active_church_id: AUTRE }).success).toBe(
      false,
    );
  });

  it("refuse un rôle inconnu", () => {
    expect(contexteAdminSchema.safeParse({ ...complet, roles: ["roi"] }).success).toBe(false);
  });

  it("refuse une forme qui change (champ manquant)", () => {
    const sansModules = Object.fromEntries(
      Object.entries(complet).filter(([cle]) => cle !== "modules"),
    );
    expect(contexteAdminSchema.safeParse(sansModules).success).toBe(false);
  });
});

describe("tableauDeBordSchema", () => {
  const kpis = {
    period_from: "2030-06-01",
    period_to: "2030-06-20",
    last_service_title: "Prière (tableau)",
    last_service_at: "2030-06-19T19:00:00-04:00",
    last_present: 2,
    last_visitors: 1,
    last_children: 0,
    avg_last_4: 2,
    period_avg: 2,
    previous_avg: null,
    newcomers: 1,
    previous_newcomers: 1,
    donations_cents: 35000,
    donation_categories: 2,
    currency: "CAD",
    to_follow: 0,
    to_call: 0,
  };
  const complet = {
    kpis,
    donation_categories: [
      {
        category_id: CATEGORIE,
        category_name: "Offrande",
        currency: "CAD",
        total_cents: 30000,
        offerings_cents: 30000,
        named_cents: 0,
        donations: 1,
      },
    ],
    tribes: [{ tribe_id: TRIBU, tribe_name: "Tribu Nord", present: 1, members: 2 }],
    weekly: [{ week_end: "2030-06-23", average: 2, services: 2, last_year_average: null }],
    monthly: [
      {
        month: "2030-06-01",
        newcomers: 1,
        last_year_newcomers: 0,
        donations_cents: 35000,
        last_year_donations_cents: 0,
        currency: "CAD",
      },
    ],
    tribe_options: [{ id: TRIBU, name: "Tribu Nord" }],
    service_type_options: [{ id: TYPE, name: "Culte" }],
  };

  it("accepte un tableau complet", () => {
    expect(tableauDeBordSchema.parse(complet)).toEqual(complet);
  });

  it("accepte une tribu inconnue dans l'adresse : indicateurs et séries absents, listes gardées", () => {
    const sansFiltre = {
      ...complet,
      kpis: null,
      donation_categories: null,
      weekly: null,
      monthly: null,
    };
    expect(tableauDeBordSchema.parse(sansFiltre)).toEqual(sansFiltre);
  });

  it("refuse un nombre qui n'est pas entier (un montant toujours en cents)", () => {
    expect(
      tableauDeBordSchema.safeParse({ ...complet, kpis: { ...kpis, donations_cents: 350.5 } })
        .success,
    ).toBe(false);
  });

  it("refuse une forme qui change (liste manquante)", () => {
    const sansTribus = Object.fromEntries(
      Object.entries(complet).filter(([cle]) => cle !== "tribes"),
    );
    expect(tableauDeBordSchema.safeParse(sansTribus).success).toBe(false);
  });
});

describe("ficheAdminSchema", () => {
  const complet = {
    membership: {
      id: "ae000000-0000-4000-8000-000000000009",
      person_id: "ad000000-0000-4000-8000-000000000009",
      status: "assembly",
      consent_at: null,
      consent_by_person_id: null,
      archived_at: null,
    },
    person: {
      first_name: "Fidèle",
      last_name: "Test",
      sex: null,
      email: "fidele@test.local",
      phone: null,
      anonymized_at: null,
    },
    groups: [{ group_type: "tribe", group_id: TRIBU }],
    tribes: [{ id: TRIBU, name: "Tribu 3" }],
    departments: [],
    household: [
      { person_id: "ad000000-0000-4000-8000-000000000009", relation: "responsible" },
      { person_id: "ad000002-0000-4000-8000-000000000001", relation: "child" },
    ],
    people: [
      {
        id: "ad000002-0000-4000-8000-000000000001",
        first_name: "Enfant",
        last_name: "Test",
        birth_date: "2019-11-26",
      },
    ],
    people_memberships: [
      {
        id: "ae000002-0000-4000-8000-000000000001",
        person_id: "ad000002-0000-4000-8000-000000000001",
      },
    ],
    notes_retention_years: 5,
    note_permissions: { can_read: true, can_write: true },
    visit_access: true,
    history: [
      {
        id: "af000000-0000-4000-8000-000000000001",
        old_status: null,
        new_status: "assembly",
        reason: "registration",
        changed_at: "2026-11-26T19:47:11.769612+00:00",
      },
    ],
    path: [{ step_key: "baptism", required: true, done: false, completed_on: null }],
    can_record_step: true,
  };

  it("accepte une fiche complète", () => {
    expect(ficheAdminSchema.parse(complet)).toEqual(complet);
  });

  it("refuse un motif d'historique ou une étape inconnus", () => {
    expect(
      ficheAdminSchema.safeParse({
        ...complet,
        history: [{ ...complet.history[0], reason: "autre" }],
      }).success,
    ).toBe(false);
    expect(
      ficheAdminSchema.safeParse({ ...complet, path: [{ ...complet.path[0], step_key: "autre" }] })
        .success,
    ).toBe(false);
  });

  it("refuse une forme qui change (fiche manquante)", () => {
    const sansFiche = Object.fromEntries(
      Object.entries(complet).filter(([cle]) => cle !== "person"),
    );
    expect(ficheAdminSchema.safeParse(sansFiche).success).toBe(false);
  });
});
