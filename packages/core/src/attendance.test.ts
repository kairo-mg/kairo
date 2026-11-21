import { expect, it } from "vitest";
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
