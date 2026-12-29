"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@kairo/ui/components/icon";
import {
  offlineFamily,
  offlineEntrySchema,
  offlineScopeKey,
  sendOfflineEntries,
  type OfflineEntry,
  type OfflineScope,
  type OfflineSnapshot,
} from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import {
  activeOfflineScope,
  clearOfflineDirectories,
  offlineEntries,
  offlineMarker,
  OFFLINE_CHANGED,
  putOfflineEntry,
  readOfflineDirectory,
  removeOfflineEntry,
  saveOfflineDirectory,
} from "../../../../lib/offline/checkin-store";
import { loadOfflineDirectory, syncOfflineEntry } from "./offline-actions";

type Props = { scope: OfflineScope; sessionId: string; serviceId: string };
export function OfflineCheckin({ scope, sessionId, serviceId }: Props) {
  const t = useTranslations("admin.offlineCheckin");
  const key = offlineScopeKey(scope),
    marker = offlineMarker(key, sessionId);
  const [snapshot, setSnapshot] = useState<OfflineSnapshot | null>(null);
  const [entries, setEntries] = useState<OfflineEntry[]>([]);
  const [online, setOnline] = useState(true);
  const [phase, setPhase] = useState<"preparing" | "ready" | "locked" | "storageError">(
    "preparing",
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useRef<() => Promise<void>>(async () => {});
  const root = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    let active = true,
      running = false,
      requested = false;
    const valid = () => active && activeOfflineScope() === marker;
    const currentEntries = async () =>
      (await offlineEntries(key)).filter((entry) => entry.serviceId === serviceId);
    const update = async () => {
      if (!active) return;
      if (running) {
        requested = true;
        return;
      }
      running = true;
      try {
        if (!valid()) {
          setSnapshot(null);
          setEntries([]);
          setPhase("locked");
          return;
        }
        const queued = await currentEntries();
        if (valid()) setEntries(queued);
        let cached = await readOfflineDirectory(key, serviceId, sessionId);
        let connected = navigator.onLine;
        if (connected) {
          let fresh: OfflineSnapshot | null;
          try {
            fresh = await loadOfflineDirectory(serviceId);
          } catch {
            fresh = cached;
            connected = false;
          }
          if (!fresh) {
            await clearOfflineDirectories();
            if (active) {
              setSnapshot(null);
              setPhase("locked");
            }
            return;
          }
          if (offlineScopeKey(fresh.scope) !== key || fresh.sessionId !== sessionId || !valid())
            return;
          // Une coupure pendant la requête ne doit pas écraser une copie locale déjà verrouillée.
          connected = navigator.onLine;
          if (connected) {
            await saveOfflineDirectory(fresh);
            cached = fresh;
          } else cached = await readOfflineDirectory(key, serviceId, sessionId);
        }
        if (!cached || cached.expiresAt <= Date.now()) {
          await clearOfflineDirectories();
          if (active) {
            setSnapshot(null);
            setPhase("locked");
          }
          return;
        }
        if (!valid()) return;
        const pending = await currentEntries();
        const acknowledged = new Set<string>();
        if (connected) {
          await sendOfflineEntries(
            pending,
            (entry) => (valid() ? syncOfflineEntry(entry) : Promise.resolve("unavailable")),
            async (entry) => {
              await removeOfflineEntry(entry.clientId);
              acknowledged.add(entry.personId);
            },
            async (entry, state) => {
              await putOfflineEntry({ ...entry, state }, sessionId);
            },
          );
        }
        if (acknowledged.size) {
          cached = {
            ...cached,
            people: cached.people.map((person) =>
              acknowledged.has(person.person_id) ? { ...person, present: true } : person,
            ),
          };
          if (valid()) await saveOfflineDirectory(cached);
          window.dispatchEvent(new Event("kairo:attendance-changed"));
        }
        const remaining = await currentEntries();
        if (valid()) {
          setSnapshot(cached);
          setEntries(remaining);
          setOnline(connected);
          setPhase("ready");
        }
      } catch {
        if (active) {
          setSnapshot(null);
          setPhase("storageError");
        }
      } finally {
        running = false;
        // Ne perdre aucun événement de stockage ou de réseau reçu pendant un envoi.
        if (requested && active) {
          requested = false;
          void update();
        }
      }
    };
    refresh.current = update;
    const onChange = () => {
      // Masquer tout de suite, même si une requête commencée avant la déconnexion attend encore sa réponse.
      if (activeOfflineScope() !== marker) {
        setSnapshot(null);
        setEntries([]);
        setPhase("locked");
        return;
      }
      void update();
    };
    const onOffline = () => {
      setOnline(false);
      setOpen(true);
      root.current?.scrollIntoView({ block: "start" });
      void update();
    };
    window.addEventListener("online", onChange);
    window.addEventListener("offline", onOffline);
    window.addEventListener(OFFLINE_CHANGED, onChange);
    // Les reprises relisent le stockage : deux onglets peuvent partager la même file et les mêmes accusés.
    const timer = window.setInterval(() => {
      if (!document.hidden) void update();
    }, 5000);
    // Déjà hors ligne à l'ouverture (ou avant que la page soit interactive : l'événement « offline » est alors passé
    // sans personne pour l'entendre) : le panneau s'ouvre comme si la coupure venait d'arriver. Ouvert dans la page :
    // l'événement « toggle » met l'état à jour, et la lecture qui suit affiche « Hors ligne ».
    if (!navigator.onLine && root.current) root.current.open = true;
    void update();
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("online", onChange);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener(OFFLINE_CHANGED, onChange);
    };
  }, [key, marker, serviceId, sessionId]);

  async function enqueue(personIds: string[], now: number) {
    if (!snapshot || snapshot.expiresAt <= now || activeOfflineScope() !== marker || busy) return;
    setBusy(true);
    try {
      const saved = await offlineEntries(key);
      for (const personId of personIds) {
        const person = snapshot.people.find((item) => item.person_id === personId);
        if (
          !person ||
          person.present ||
          saved.some((entry) => entry.serviceId === serviceId && entry.personId === personId)
        )
          continue;
        await putOfflineEntry(
          {
            scope,
            serviceId,
            personId,
            clientId: crypto.randomUUID(),
            queuedAt: new Date(now).toISOString(),
            state: "pending",
          },
          sessionId,
        );
      }
      setEntries((await offlineEntries(key)).filter((entry) => entry.serviceId === serviceId));
      await refresh.current();
    } catch {
      setPhase("storageError");
    } finally {
      setBusy(false);
    }
  }
  async function retry(entry: OfflineEntry, reason?: string) {
    try {
      await putOfflineEntry(
        { ...entry, state: "pending", ...(reason ? { reason } : {}) },
        sessionId,
      );
      await refresh.current();
    } catch {
      setPhase("storageError");
    }
  }
  const normalise = (value: string) =>
    value
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLocaleLowerCase("fr");
  const people = (snapshot?.people ?? []).filter((person) =>
    normalise(`${person.first_name} ${person.last_name}`).includes(normalise(query.trim())),
  );
  return (
    <details
      ref={root}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group rounded-card border border-card-line bg-card px-4 py-2"
    >
      <summary className="flex min-h-button cursor-pointer list-none items-center gap-2 text-item font-semibold [&::-webkit-details-marker]:hidden">
        <Icon
          name="chevron-right"
          className="size-4.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
        />
        {t("title")}
      </summary>
      <div className="flex flex-col gap-3 pt-3">
        <p data-testid="offline-sync-status" role="status" className="text-item font-semibold">
          {t(online ? "onlineStatus" : "offlineStatus", { count: entries.length })}
        </p>
        <p className="text-small text-muted-foreground">{t("help")}</p>
        {phase !== "ready" ? (
          <p role={phase === "preparing" ? "status" : "alert"} className="text-item">
            {t(phase)}
          </p>
        ) : (
          <>
            <label className="flex flex-col gap-2 text-small font-semibold">
              {t("search")}
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={100}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {people.map((person) => {
                const pending = entries.some((entry) => entry.personId === person.person_id);
                const family = snapshot ? offlineFamily(snapshot.people, person.person_id) : [];
                const name = `${person.first_name} ${person.last_name}`;
                return (
                  <div
                    role="group"
                    aria-label={name}
                    key={person.person_id}
                    className="flex min-w-0 flex-col gap-2 rounded-card border border-border p-3"
                  >
                    <span className="break-words text-item font-semibold">{name}</span>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || person.present || pending}
                      onClick={() => void enqueue([person.person_id], Date.now())}
                    >
                      {t(person.present ? "present" : pending ? "queued" : "record")}
                    </Button>
                    {family.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          busy ||
                          family.every(
                            (item) =>
                              item.present ||
                              entries.some((entry) => entry.personId === item.person_id),
                          )
                        }
                        onClick={() =>
                          void enqueue(
                            family.map((item) => item.person_id),
                            Date.now(),
                          )
                        }
                      >
                        {t("family")}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
            {entries
              .filter((entry) => entry.state !== "pending")
              .map((entry) => (
                <OfflineRefusal
                  key={entry.clientId}
                  entry={entry}
                  name={snapshot?.people.find((person) => person.person_id === entry.personId)}
                  retry={retry}
                />
              ))}
          </>
        )}
      </div>
    </details>
  );
}

function OfflineRefusal({
  entry,
  name,
  retry,
}: {
  entry: OfflineEntry;
  name: OfflineSnapshot["people"][number] | undefined;
  retry: (entry: OfflineEntry, reason?: string) => Promise<void>;
}) {
  const t = useTranslations("admin.offlineCheckin");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (
          entry.state === "needsReason" &&
          !offlineEntrySchema.safeParse({ ...entry, reason }).success
        ) {
          setInvalid(true);
          return;
        }
        setInvalid(false);
        setPending(true);
        void retry(entry, reason || undefined).finally(() => setPending(false));
      }}
      className="flex flex-col gap-3 rounded-card border border-border p-3"
    >
      <p className="text-item">
        {t(entry.state === "needsReason" ? "needsReason" : "refused", {
          name: name ? `${name.first_name} ${name.last_name}` : t("unknownPerson"),
        })}
      </p>
      {entry.state === "needsReason" && (
        <label className="flex flex-col gap-2 text-small">
          {t("reason")}
          <Input
            required
            minLength={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      )}
      {invalid && (
        <p role="alert" className="text-small">
          {t("invalidReason")}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {t("retry")}
      </Button>
    </form>
  );
}
