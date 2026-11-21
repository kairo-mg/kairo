import { expect, it } from "vitest";
import { attendanceSchema, scanConfirmationSchema, isAttendanceProofFresh } from "./attendance";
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
