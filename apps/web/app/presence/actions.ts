"use server";

import { scanConfirmationSchema } from "@kairo/core";
import { getAttendanceScan } from "../../lib/attendance-scan";
import { journaliserException } from "../../lib/journal";

export type AttendanceState = "ready" | "recorded" | "alreadyRecorded" | "expired" | "unavailable";

export async function confirmAttendance(
  _previous: AttendanceState,
  form: FormData,
): Promise<AttendanceState> {
  if (!scanConfirmationSchema.safeParse(Object.fromEntries(form)).success) return "unavailable";
  try {
    const scan = await getAttendanceScan();
    if (!scan) return "expired";
    if (scan.service.already_recorded) return "alreadyRecorded";
    const { data, error } = await scan.admin.rpc("confirm_scanned_attendance", {
      ...scan.params,
      p_scanned_at: new Date(scan.scannedAt).toISOString(),
    });
    if (error) return "unavailable";
    // Conserver le cookie évite le rafraîchissement de la page pendant l'affichage
    // du résultat. L'unicité en base protège les doubles clics et les scans suivants.
    return data ? "recorded" : "expired";
  } catch (error) {
    journaliserException("presence.confirmation", error, "confirm_scanned_attendance");
    return "unavailable";
  }
}
