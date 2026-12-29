"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@kairo/ui/components/icon";
import type { AttendanceSummary } from "@kairo/core";
import { loadAttendanceSummary } from "./summary-actions";
import { CorrectionForm } from "./correction-form";

export function LiveAttendance({
  serviceId,
  initial,
}: {
  serviceId: string;
  initial: AttendanceSummary | null;
}) {
  const t = useTranslations("admin.attendanceLive");
  const [summary, setSummary] = useState(initial);
  const [unavailable, setUnavailable] = useState(initial === null);
  useEffect(() => {
    let active = true;
    let running = false;
    // Une requête à la fois, seulement sur un onglet visible. La session et les droits sont revérifiés à chaque lecture.
    const refresh = async () => {
      if (document.hidden || running) return;
      running = true;
      try {
        const result = await loadAttendanceSummary(serviceId);
        if (active) {
          setSummary(result);
          setUnavailable(result === null);
        }
      } catch {
        // Une panne de transport peut survenir avant l’exécution de l’action serveur.
        if (active) {
          setSummary(null);
          setUnavailable(true);
        }
      } finally {
        running = false;
      }
    };
    const timer = window.setInterval(() => {
      void refresh();
    }, 3000);
    const onChange = () => {
      void refresh();
    };
    window.addEventListener("kairo:attendance-changed", onChange);
    document.addEventListener("visibilitychange", onChange);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("kairo:attendance-changed", onChange);
      document.removeEventListener("visibilitychange", onChange);
    };
  }, [serviceId]);
  return (
    <section aria-label={t("title")} className="flex w-full max-w-md flex-col gap-2">
      <h2 className="sr-only">{t("title")}</h2>
      {unavailable && (
        <p role="alert" className="text-small">
          {t("unavailable")}
        </p>
      )}
      {summary && (
        <>
          <dl
            aria-live="polite"
            aria-atomic="true"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {(["total", "members", "visitors", "children"] as const).map((key) => (
              <div key={key} className="rounded-card border border-card-line bg-card p-2">
                <dt className="text-small text-muted-foreground">{t(key)}</dt>
                <dd data-testid={`attendance-${key}`} className="text-title font-semibold">
                  {summary[key]}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-small text-muted-foreground">{t("countsHelp")}</p>
          <details className="group">
            <summary className="flex min-h-button cursor-pointer list-none items-center gap-1.5 text-small font-semibold text-primary [&::-webkit-details-marker]:hidden">
              <Icon
                name="chevron-right"
                className="size-4.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
              />
              {t("corrections")}
            </summary>
            <div className="flex flex-col gap-2 pt-3">
              {summary.people.map((person) => (
                <CorrectionForm
                  key={`${person.personId}:${person.present}`}
                  serviceId={serviceId}
                  personId={person.personId}
                  present={person.present}
                  name={`${person.firstName} ${person.lastName}`}
                />
              ))}
            </div>
          </details>
        </>
      )}
    </section>
  );
}
