import {
  offlineEntrySchema,
  offlineScopeKey,
  offlineSnapshotSchema,
  type OfflineEntry,
  type OfflineSnapshot,
} from "@kairo/core";
export const OFFLINE_SCOPE = "kairo-offline-scope";
export const OFFLINE_CHANGED = "kairo:offline-changed";
const DATABASE = "kairo-offline-checkin";

// Deux magasins natifs suffisent ; aucune dépendance ni copie des contacts ou des naissances.
async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("directories");
      request.result.createObjectStore("entries", { keyPath: "clientId" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Stockage local indisponible"));
    request.onblocked = () => reject(new Error("Stockage local occupé"));
  });
}
async function transaction<T>(
  store: string,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let request: IDBRequest<T>;
    try {
      request = work(tx.objectStore(store));
    } catch (error) {
      tx.abort();
      db.close();
      reject(error);
      return;
    }
    tx.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    tx.onabort = tx.onerror = () => {
      db.close();
      reject(new Error("Écriture locale interrompue"));
    };
  });
}
export function activeOfflineScope(): string | null {
  try {
    return localStorage.getItem(OFFLINE_SCOPE);
  } catch {
    return null;
  }
}
export function offlineMarker(scope: string, session: string): string {
  return `${scope}:${session}`;
}
export async function saveOfflineDirectory(snapshot: OfflineSnapshot): Promise<void> {
  const value = offlineSnapshotSchema.parse(snapshot);
  const marker = offlineMarker(offlineScopeKey(value.scope), value.sessionId);
  if (activeOfflineScope() !== marker) throw new Error("Contexte expiré");
  await transaction("directories", "readwrite", (store) => {
    // Vérifier après l’ouverture de la base aussi : une déconnexion a pu survenir entre-temps.
    if (activeOfflineScope() !== marker) throw new Error("Contexte expiré");
    return store.put(value, `${offlineScopeKey(value.scope)}:${value.serviceId}`);
  });
}
export async function readOfflineDirectory(
  scope: string,
  service: string,
  session: string,
): Promise<OfflineSnapshot | null> {
  const raw = await transaction("directories", "readonly", (store) =>
    store.get(`${scope}:${service}`),
  );
  const parsed = offlineSnapshotSchema.safeParse(raw);
  return parsed.success &&
    parsed.data.sessionId === session &&
    parsed.data.expiresAt > Date.now() &&
    activeOfflineScope() === offlineMarker(scope, session)
    ? parsed.data
    : null;
}
export async function offlineEntries(scope: string): Promise<OfflineEntry[]> {
  const raw = await transaction("entries", "readonly", (store) => store.getAll());
  return raw.flatMap((value) => {
    const parsed = offlineEntrySchema.safeParse(value);
    return parsed.success && offlineScopeKey(parsed.data.scope) === scope ? [parsed.data] : [];
  });
}
export async function putOfflineEntry(entry: OfflineEntry, session: string): Promise<void> {
  const value = offlineEntrySchema.parse(entry);
  const marker = offlineMarker(offlineScopeKey(value.scope), session);
  await transaction("entries", "readwrite", (store) => {
    if (activeOfflineScope() !== marker) throw new Error("Contexte expiré");
    return store.put(value);
  });
}
export async function removeOfflineEntry(id: string): Promise<void> {
  await transaction("entries", "readwrite", (store) => store.delete(id));
}
export async function clearOfflineDirectories(): Promise<void> {
  await transaction("directories", "readwrite", (store) => store.clear());
}
export async function clearOfflineCheckin(): Promise<void> {
  // Le marqueur est retiré avant l’attente IndexedDB : une requête retardée ne peut plus repeupler le cache.
  localStorage.removeItem(OFFLINE_SCOPE);
  window.dispatchEvent(new Event(OFFLINE_CHANGED));
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["directories", "entries"], "readwrite");
    tx.objectStore("directories").clear();
    tx.objectStore("entries").clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(new Error("Purge locale interrompue"));
    };
  });
}

// À l’expiration, masquer les noms mais conserver les UUID en attente pour une reconnexion du même compte.
export async function lockOfflineCheckin(): Promise<void> {
  localStorage.removeItem(OFFLINE_SCOPE);
  window.dispatchEvent(new Event(OFFLINE_CHANGED));
  await clearOfflineDirectories();
}

export async function pendingOfflineCount(): Promise<number> {
  // La déconnexion purge l’appareil entier, y compris la file d’une église précédemment sélectionnée.
  return (await transaction("entries", "readonly", (store) => store.getAllKeys())).length;
}
