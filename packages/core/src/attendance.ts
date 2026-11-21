import { z } from "zod";

// Seul le pointage manuel accepte un appel de session ; les scans exigent une preuve validée sur le serveur.
export const attendanceSchema = z.object({
  serviceId: z.uuid(),
  personId: z.uuid(),
  clientId: z.uuid().optional(),
});
export const scanConfirmationSchema = z.object({ confirm: z.literal("yes") });
export const ATTENDANCE_PROOF_SECONDS = 20 * 60;
export function isAttendanceProofFresh(scannedAt: number, now: number): boolean {
  return (
    Number.isFinite(scannedAt) &&
    scannedAt <= now &&
    now - scannedAt < ATTENDANCE_PROOF_SECONDS * 1000
  );
}
