import { describe, expect, it, vi } from "vitest";
import {
  offlineEntrySchema,
  offlineFamily,
  offlinePersonSchema,
  offlineScopeKey,
  sendOfflineEntries,
  type OfflineEntry,
} from "./offline-attendance";
const scope = {
  communityId: "0a000000-0000-4000-8000-000000000001",
  userId: "ab000000-0000-4000-8000-000000000006",
  churchId: "0c000000-0000-4000-8000-000000000001",
};
const entry: OfflineEntry = {
  scope,
  serviceId: "ed000000-0000-4000-8000-000000000003",
  personId: "ad000000-0000-4000-8000-000000000009",
  clientId: "ff000000-0000-4000-8000-000000000001",
  queuedAt: "2026-11-21T12:00:00.000Z",
  state: "pending",
};
describe("file de pointage hors ligne", () => {
  it("sépare les comptes, communautés et églises", () => {
    expect(offlineScopeKey(scope)).not.toBe(offlineScopeKey({ ...scope, userId: entry.personId }));
    expect(offlineScopeKey(scope)).not.toBe(
      offlineScopeKey({ ...scope, churchId: entry.personId }),
    );
    expect(offlineScopeKey(scope)).not.toBe(
      offlineScopeKey({ ...scope, communityId: entry.personId }),
    );
  });
  it.each([
    { clientId: "invalide" },
    { serviceId: "invalide" },
    { personId: "invalide" },
    { queuedAt: "invalide" },
    { reason: " " },
    { reason: "a".repeat(501) },
    { state: "recorded" },
  ])("refuse une entrée invalide %j", (change) =>
    expect(offlineEntrySchema.safeParse({ ...entry, ...change }).success).toBe(false),
  );
  it("n’accepte ni naissance ni contact dans une personne locale", () => {
    const person = {
      person_id: entry.personId,
      first_name: "Parent",
      last_name: "Fictif",
      household_ids: [],
      present: false,
    };
    expect(offlinePersonSchema.safeParse(person).success).toBe(true);
    for (const extra of [
      { birth_date: "2020-01-01" },
      { email: "personne@test.local" },
      { phone: "fictif" },
    ])
      expect(offlinePersonSchema.safeParse({ ...person, ...extra }).success).toBe(false);
  });
  it("retrouve seulement le foyer de la personne choisie", () => {
    const p = {
      person_id: entry.personId,
      first_name: "Parent",
      last_name: "Fictif",
      household_ids: [entry.clientId],
      present: false,
    };
    const child = { ...p, person_id: scope.userId };
    const other = { ...p, person_id: scope.churchId, household_ids: [] };
    expect(offlineFamily([p, child, other], p.person_id)).toEqual([p, child]);
    expect(offlineFamily([p], "inconnu")).toEqual([]);
  });
  it("supprime seulement après un accusé de succès", async () => {
    const ack = vi.fn(),
      block = vi.fn();
    await sendOfflineEntries([entry], async () => "recorded", ack, block);
    expect(ack).toHaveBeenCalledWith(entry);
    expect(block).not.toHaveBeenCalled();
  });
  it("conserve un envoi dont l’accusé est perdu puis le renvoie avec le même UUID", async () => {
    const ack = vi.fn(),
      block = vi.fn(),
      send = vi
        .fn()
        .mockRejectedValueOnce(new Error("coupure fictive"))
        .mockResolvedValueOnce("recorded");
    await sendOfflineEntries([entry], send, ack, block);
    expect(ack).not.toHaveBeenCalled();
    await sendOfflineEntries([entry], send, ack, block);
    expect(send.mock.calls[0]![0].clientId).toBe(send.mock.calls[1]![0].clientId);
    expect(ack).toHaveBeenCalledOnce();
  });
  it("arrête la reprise sur une panne et conserve les suivants", async () => {
    const send = vi.fn().mockResolvedValue("unavailable"),
      ack = vi.fn();
    await sendOfflineEntries([entry, { ...entry, clientId: scope.userId }], send, ack, vi.fn());
    expect(send).toHaveBeenCalledOnce();
    expect(ack).not.toHaveBeenCalled();
  });
  it("conserve les refus et attend un motif ou une intervention", async () => {
    const block = vi.fn(),
      ack = vi.fn();
    await sendOfflineEntries([entry], async () => "needsReason", ack, block);
    expect(block).toHaveBeenCalledWith(entry, "needsReason");
    expect(ack).not.toHaveBeenCalled();
    const send = vi.fn();
    await sendOfflineEntries([{ ...entry, state: "refused" }], send, ack, block);
    expect(send).not.toHaveBeenCalled();
  });
});
