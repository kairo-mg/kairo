"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import { Button } from "@kairo/ui/components/button";
import type { Database } from "@kairo/db";
import { markAbsenceNotificationRead } from "./actions";
type Row = Database["public"]["Functions"]["my_absence_notifications"]["Returns"][number];
export function NotificationList({ rows }: { rows: Row[] }) {
  const t = useTranslations("admin.absenceAlerts"),
    format = useFormatter(),
    router = useRouter();
  const [pending, setPending] = useState<string | null>(null),
    [failed, setFailed] = useState(false);
  return (
    <section
      aria-labelledby="absence-alerts-title"
      className="flex min-w-0 flex-col gap-3 rounded-card border border-card-line bg-card p-5"
    >
      <h2 id="absence-alerts-title" className="text-title font-semibold">
        {t("listTitle")}
      </h2>
      {!rows.length && <p className="text-item text-muted-foreground">{t("empty")}</p>}
      {failed && (
        <p role="alert" className="text-item">
          {t("technical")}
        </p>
      )}
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((row) => (
          <li key={row.id} className="flex min-w-0 flex-col gap-2 py-3">
            <h3 className="break-words text-item font-semibold">
              {row.first_name} {row.last_name}
            </h3>
            <p className="text-small">{t("message", { count: row.weeks_absent })}</p>
            <p className="text-small text-muted-foreground">
              {t("date", {
                date: format.dateTime(new Date(`${row.created_for_date}T12:00:00Z`), {
                  dateStyle: "long",
                  timeZone: "UTC",
                }),
              })}
            </p>
            <p className="text-small">
              {t(row.status === "done" ? "closed" : row.read_at ? "read" : "unread")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                prefetch={false}
                href={`/admin/fideles/${row.membership_id}`}
                className="flex min-h-button items-center font-semibold text-primary underline"
              >
                {t("file")}
              </Link>
              {!row.read_at && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending !== null}
                  onClick={() => {
                    setPending(row.id);
                    setFailed(false);
                    void markAbsenceNotificationRead(row.id)
                      .then((result) => {
                        if (result.ok) router.refresh();
                        else setFailed(true);
                      })
                      .catch(() => setFailed(true))
                      .finally(() => setPending(null));
                  }}
                >
                  {t(pending === row.id ? "saving" : "markRead")}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-small text-muted-foreground">{t("limit")}</p>
    </section>
  );
}
