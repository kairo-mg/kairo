"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations, useFormatter } from "next-intl";
import type { PastoralVisit } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import {
  addPastoralVisitAddendum,
  createPastoralVisit,
  readPastoralVisits,
} from "./pastoral-visit-actions";
export function PastoralVisits({
  membershipId,
  canWrite,
}: {
  membershipId: string;
  canWrite: boolean;
}) {
  const t = useTranslations("admin.pastoralVisits"),
    format = useFormatter();
  const [visits, setVisits] = useState<PastoralVisit[] | null>(null);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<"saved" | "addendumSaved" | "error" | null>(null);
  const generation = useRef(0);
  // Vrai une fois React chargé : avant, « Consulter le journal » n'aurait aucun effet (un clic perdu, vu en e2e sur
  // tablette quand la page est plus lente) ; le bouton reste donc désactivé jusque-là, comme la caméra du pointage
  const pret = useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        generation.current++;
        setVisits(null);
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  async function read() {
    const request = ++generation.current;
    setPending(true);
    setVisits(null);
    setStatus(null);
    try {
      const result = await readPastoralVisits(membershipId);
      // Une réponse ancienne ne doit pas réafficher des données masquées en quittant l’onglet.
      if (request !== generation.current || document.hidden) return;
      if (result.ok) setVisits(result.visits);
      else setStatus("error");
    } catch {
      setStatus("error");
    } finally {
      setPending(false);
    }
  }
  return (
    <section
      aria-labelledby="pastoral-visits"
      className="flex min-w-0 flex-col gap-3 rounded-card border border-card-line bg-card p-5"
    >
      <h2 id="pastoral-visits" className="text-title font-semibold">
        {t("title")}
      </h2>
      <p className="text-small text-muted-foreground">{t("privacy")}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={!pret || pending}
          onClick={() => void read()}
        >
          {t(pending ? "loading" : "read")}
        </Button>
        {visits !== null && (
          <Button type="button" variant="outline" onClick={() => setVisits(null)}>
            {t("hide")}
          </Button>
        )}
      </div>
      {visits !== null &&
        (visits.length === 0 ? (
          <p className="text-item">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {visits.map((visit) => (
              <li
                key={visit.id}
                className="flex min-w-0 flex-col gap-2 rounded-card bg-background p-3"
              >
                <p className="text-small text-muted-foreground">
                  {t("datedKind", {
                    kind: t(visit.kind),
                    date: format.dateTime(new Date(`${visit.happened_on}T12:00:00Z`), {
                      dateStyle: "long",
                      timeZone: "UTC",
                    }),
                  })}
                </p>
                <p className="whitespace-pre-wrap break-words text-item">{visit.summary}</p>
                {visit.follow_up && (
                  <p className="whitespace-pre-wrap break-words text-item">
                    {t("followUpText", { text: visit.follow_up })}
                  </p>
                )}
                {/* Lot H2 · Les précisions, dans l'ordre ; la visite elle-même ne se réécrit pas */}
                {visit.addenda.map((a) => (
                  <p
                    key={a.id}
                    className="border-l-2 border-border pl-3 whitespace-pre-wrap break-words text-item"
                  >
                    {t("addendumText", {
                      date: format.dateTime(new Date(a.created_at), { dateStyle: "long" }),
                      text: a.body,
                    })}
                  </p>
                ))}
                {canWrite && (
                  <details>
                    <summary className="flex min-h-button cursor-pointer items-center text-small font-semibold text-primary">
                      {t("addendum")}
                    </summary>
                    <form
                      className="flex flex-col gap-2 pt-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const data = new FormData(event.currentTarget);
                        setPending(true);
                        setStatus(null);
                        void addPastoralVisitAddendum({
                          visitId: visit.id,
                          body: data.get("body"),
                        })
                          .then(async (ok) => {
                            setStatus(ok ? "addendumSaved" : "error");
                            if (ok) await read();
                          })
                          .catch(() => setStatus("error"))
                          .finally(() => setPending(false));
                      }}
                    >
                      <label className="flex flex-col gap-2 text-small font-semibold">
                        {t("addendumLabel")}
                        <textarea
                          name="body"
                          required
                          maxLength={2000}
                          rows={3}
                          className="w-full rounded-field border border-input bg-background p-3 text-item outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </label>
                      <Button type="submit" variant="outline" disabled={pending}>
                        {t("addendumSave")}
                      </Button>
                    </form>
                  </details>
                )}
              </li>
            ))}
          </ul>
        ))}
      {canWrite && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget,
              data = new FormData(form);
            setPending(true);
            setVisits(null);
            setStatus(null);
            void createPastoralVisit({
              membershipId,
              kind: data.get("kind"),
              happenedOn: data.get("happenedOn"),
              summary: data.get("summary"),
              followUp: data.get("followUp"),
            })
              .then((ok) => {
                setStatus(ok ? "saved" : "error");
                if (ok) form.reset();
              })
              .catch(() => setStatus("error"))
              .finally(() => setPending(false));
          }}
        >
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("kind")}
            <select
              name="kind"
              className="min-h-button rounded-field border border-input bg-background px-3 text-item focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="visit">{t("visit")}</option>
              <option value="call">{t("call")}</option>
            </select>
          </label>
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("date")}
            <Input type="date" name="happenedOn" required />
          </label>
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("summary")}
            <textarea
              name="summary"
              required
              maxLength={5000}
              rows={4}
              className="w-full rounded-field border border-input bg-background p-3 text-item outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("followUp")}
            <textarea
              name="followUp"
              maxLength={2000}
              rows={3}
              className="w-full rounded-field border border-input bg-background p-3 text-item outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <Button type="submit" disabled={pending}>
            {t("save")}
          </Button>
        </form>
      )}
      {status && (
        <p role={status === "error" ? "alert" : "status"} className="text-item">
          {t(status)}
        </p>
      )}
    </section>
  );
}

// Aucun abonnement : la valeur ne change qu'une fois, au passage du serveur au navigateur
function sansAbonnement() {
  return () => {};
}
