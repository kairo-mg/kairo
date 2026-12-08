import { attendanceCorrectionSchema, attendanceSummarySchema } from "./attendance";
import { describe, expect, it } from "vitest";
import {
  checkinFilterSchema,
  cardCheckinSchema,
  familyCheckinSchema,
  attendanceSchema,
  scanConfirmationSchema,
  isAttendanceProofFresh,
} from "./attendance";
it("accepte uniquement les identifiants valides", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  expect(attendanceSchema.safeParse({ serviceId: id, personId: id }).success).toBe(true);
  expect(attendanceSchema.safeParse({ serviceId: "faux", personId: id }).success).toBe(false);
});
it("la présence expire strictement à vingt minutes, sans accepter une heure future", () => {
  expect(isAttendanceProofFresh(0, 1199999)).toBe(true);
  expect(isAttendanceProofFresh(0, 1200000)).toBe(false);
  expect(isAttendanceProofFresh(100, 99)).toBe(false);
  expect(isAttendanceProofFresh(NaN, 100)).toBe(false);
});

it("exige une confirmation explicite", () => {
  expect(scanConfirmationSchema.safeParse({ confirm: "yes" }).success).toBe(true);
  for (const value of [{}, { confirm: "no" }, { confirm: true }])
    expect(scanConfirmationSchema.safeParse(value).success).toBe(false);
});

it("valide les enfants sélectionnés sans accepter un identifiant arbitraire", () => {
  expect(
    scanConfirmationSchema.safeParse({
      confirm: "yes",
      children: ["00000000-0000-4000-8000-000000000001"],
    }).success,
  ).toBe(true);
  expect(scanConfirmationSchema.safeParse({ confirm: "yes", children: ["invalide"] }).success).toBe(
    false,
  );
});

it("sépare la validation des cartes et du pointage manuel", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  expect(cardCheckinSchema.safeParse({ serviceId: id, token: "a".repeat(43) }).success).toBe(true);
  expect(cardCheckinSchema.safeParse({ serviceId: id, token: "a" }).success).toBe(false);
  expect(
    familyCheckinSchema.safeParse({ serviceId: id, membershipId: id, people: [id] }).success,
  ).toBe(true);
  expect(
    familyCheckinSchema.safeParse({ serviceId: id, membershipId: id, people: [] }).success,
  ).toBe(false);
});

it("valide la recherche du pointage", () => {
  expect(checkinFilterSchema.safeParse({ query: "  Nom  " }).success).toBe(true);
  expect(checkinFilterSchema.safeParse({ serviceId: "invalide" }).success).toBe(false);
  expect(checkinFilterSchema.safeParse({ query: "a".repeat(101) }).success).toBe(false);
});

describe("correction et compteurs de présence", () => {
  const correction = {
    serviceId: "ed000000-0000-4000-8000-000000000003",
    personId: "ad000000-0000-4000-8000-000000000009",
    present: "yes",
    reason: "  Erreur de pointage (fictif)  ",
  };
  it("valide le motif et convertit explicitement le choix", () => {
    expect(attendanceCorrectionSchema.parse(correction)).toMatchObject({
      present: true,
      reason: "Erreur de pointage (fictif)",
    });
    expect(attendanceCorrectionSchema.parse({ ...correction, present: "no" }).present).toBe(false);
  });
  it.each([
    { reason: "  " },
    { reason: "ab" },
    { reason: "a".repeat(501) },
    { personId: "invalide" },
    { serviceId: "invalide" },
    { present: true },
  ])("refuse une correction invalide %j", (change) => {
    expect(attendanceCorrectionSchema.safeParse({ ...correction, ...change }).success).toBe(false);
  });
  it("n’accepte que des compteurs entiers positifs et des noms sans champs supplémentaires", () => {
    const summary = { total: 1, members: 1, visitors: 0, children: 0, people: [] };
    expect(attendanceSummarySchema.safeParse(summary).success).toBe(true);
    expect(attendanceSummarySchema.safeParse({ ...summary, total: -1 }).success).toBe(false);
    expect(attendanceSummarySchema.safeParse({ ...summary, visitors: 0.5 }).success).toBe(false);
    expect(
      attendanceSummarySchema.safeParse({
        ...summary,
        people: [
          {
            personId: correction.personId,
            firstName: "Test",
            lastName: "Fictif",
            present: true,
            birthDate: "2020-01-01",
          },
        ],
      }).success,
    ).toBe(false);
  });
});
