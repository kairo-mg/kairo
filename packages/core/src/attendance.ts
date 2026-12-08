import { z } from "zod";

// Seul le pointage manuel accepte un appel de session ; les scans exigent une preuve validée sur le serveur.
export const attendanceSchema = z.object({
  serviceId: z.uuid(),
  personId: z.uuid(),
  clientId: z.uuid().optional(),
});
export const scanConfirmationSchema = z.object({
  confirm: z.literal("yes"),
  children: z.array(z.uuid()).max(30).default([]),
});
export const ATTENDANCE_PROOF_SECONDS = 20 * 60;
export function isAttendanceProofFresh(scannedAt: number, now: number): boolean {
  return (
    Number.isFinite(scannedAt) &&
    scannedAt <= now &&
    now - scannedAt < ATTENDANCE_PROOF_SECONDS * 1000
  );
}

// Les méthodes restent distinctes : un formulaire manuel ne peut pas se déclarer scan de carte.
export const cardCheckinSchema = z.object({
  serviceId: z.uuid(),
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
export const familyCheckinSchema = z.object({
  serviceId: z.uuid(),
  membershipId: z.uuid(),
  people: z.array(z.uuid()).min(1).max(30),
});

export const checkinFilterSchema = z.object({
  serviceId: z.uuid().optional(),
  membershipId: z.uuid().optional(),
  query: z.string().trim().max(100).default(""),
});

export const attendanceCorrectionSchema = z.object({
  serviceId: z.uuid(),
  personId: z.uuid(),
  present: z.enum(["yes", "no"]).transform((value) => value === "yes"),
  reason: z.string().trim().min(3).max(500),
});

// Le navigateur ne reçoit que les noms nécessaires au pointage, jamais de naissance.
export const attendanceSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  members: z.number().int().nonnegative(),
  visitors: z.number().int().nonnegative(),
  children: z.number().int().nonnegative(),
  people: z.array(
    z
      .object({
        personId: z.uuid(),
        firstName: z.string(),
        lastName: z.string(),
        present: z.boolean(),
      })
      .strict(),
  ),
});
export type AttendanceSummary = z.infer<typeof attendanceSummarySchema>;
