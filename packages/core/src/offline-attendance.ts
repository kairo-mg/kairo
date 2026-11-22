import { z } from "zod";

export const offlineScopeSchema = z
  .object({ communityId: z.uuid(), userId: z.uuid(), churchId: z.uuid() })
  .strict();
export type OfflineScope = z.infer<typeof offlineScopeSchema>;
export function offlineScopeKey(scope: OfflineScope): string {
  return `${scope.communityId}:${scope.userId}:${scope.churchId}`;
}
export const offlinePersonSchema = z
  .object({
    person_id: z.uuid(),
    first_name: z.string(),
    last_name: z.string(),
    household_ids: z.array(z.uuid()),
    present: z.boolean(),
  })
  .strict();
export const offlineSnapshotSchema = z
  .object({
    scope: offlineScopeSchema,
    sessionId: z.uuid(),
    serviceId: z.uuid(),
    expiresAt: z.number().int().positive(),
    people: z.array(offlinePersonSchema),
  })
  .strict();
export type OfflineSnapshot = z.infer<typeof offlineSnapshotSchema>;
export const offlineEntrySchema = z
  .object({
    scope: offlineScopeSchema,
    serviceId: z.uuid(),
    personId: z.uuid(),
    clientId: z.uuid(),
    queuedAt: z.iso.datetime(),
    reason: z.string().trim().min(3).max(500).optional(),
    state: z.enum(["pending", "needsReason", "refused"]).default("pending"),
  })
  .strict();
export type OfflineEntry = z.infer<typeof offlineEntrySchema>;
export type OfflineSyncResult = "recorded" | "needsReason" | "refused" | "unavailable";

export function offlineFamily(
  people: OfflineSnapshot["people"],
  personId: string,
): OfflineSnapshot["people"] {
  const anchor = people.find((person) => person.person_id === personId);
  if (!anchor) return [];
  return people.filter(
    (person) =>
      person.person_id === personId ||
      person.household_ids.some((id) => anchor.household_ids.includes(id)),
  );
}

// Un accusé perdu laisse l’élément en attente : seul un succès explicite permet sa suppression.
export async function sendOfflineEntries(
  entries: OfflineEntry[],
  send: (entry: OfflineEntry) => Promise<OfflineSyncResult>,
  ack: (entry: OfflineEntry) => Promise<void>,
  block: (entry: OfflineEntry, state: "needsReason" | "refused") => Promise<void>,
): Promise<void> {
  for (const entry of entries) {
    if (entry.state !== "pending") continue;
    let result: OfflineSyncResult;
    try {
      result = await send(entry);
    } catch {
      return;
    }
    if (result === "unavailable") return;
    if (result === "recorded") await ack(entry);
    else await block(entry, result);
  }
}
