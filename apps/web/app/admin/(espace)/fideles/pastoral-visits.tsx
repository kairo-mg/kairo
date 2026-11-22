"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations, useFormatter } from "next-intl";
import type { PastoralVisit } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { createPastoralVisit, readPastoralVisits } from "./pastoral-visit-actions";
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
  const [status, setStatus] = useState<"saved" | "error" | null>(null);
  const generation = useRef(0);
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
      className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-card p-5"
    >
      <h2 id="pastoral-visits" className="text-title font-bold">
        {t("title")}
      </h2>
      <p className="text-small text-muted-foreground">{t("privacy")}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => void read()}>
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
