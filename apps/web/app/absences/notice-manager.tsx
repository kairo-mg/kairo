"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { createAbsenceNotice, cancelAbsenceNotice, type AbsenceResult } from "./actions";
type Church = { membershipId: string; name: string };
type Notice = { id: string; starts_on: string; ends_on: string; kind: string; churchName: string };
export function NoticeManager({ churches, notices }: { churches: Church[]; notices: Notice[] }) {
  const t = useTranslations("fidele.absences"),
    format = useFormatter(),
    router = useRouter();
  const [pending, setPending] = useState(false),
    [status, setStatus] = useState<"saved" | "invalid" | "refused" | "technical" | null>(null);
  async function change(action: () => Promise<AbsenceResult>) {
    setPending(true);
    setStatus(null);
    try {
      const result = await action();
      setStatus(result.ok ? "saved" : result.error);
      if (result.ok) router.refresh();
    } catch {
      setStatus("technical");
    } finally {
      setPending(false);
    }
  }
  const date = (day: string) =>
    format.dateTime(new Date(`${day}T12:00:00Z`), { dateStyle: "long", timeZone: "UTC" });
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <section
        aria-labelledby="absence-form-title"
        className="flex min-w-0 flex-col gap-3 rounded-card border border-card-line bg-card p-5"
      >
        <h2 id="absence-form-title" className="text-title font-bold">
          {t("formTitle")}
        </h2>
        <p className="text-small text-muted-foreground">{t("privacy")}</p>
        <form
          className="flex min-w-0 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            void change(() =>
              createAbsenceNotice({
                membershipId: data.get("membershipId"),
                startsOn: data.get("startsOn"),
                endsOn: data.get("endsOn"),
                kind: data.get("kind"),
              }),
            );
          }}
        >
          <label className="flex min-w-0 flex-col gap-2 text-small font-semibold">
            {t("church")}
            <select
              name="membershipId"
              required
              disabled={pending}
              className="min-h-button min-w-0 rounded-field border border-input bg-background px-3 text-item focus-visible:ring-2 focus-visible:ring-ring"
            >
              {churches.map((church) => (
                <option key={church.membershipId} value={church.membershipId}>
                  {church.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("kind")}
            <select
              name="kind"
              disabled={pending}
              className="min-h-button rounded-field border border-input bg-background px-3 text-item focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="absence">{t("absence")}</option>
              <option value="travel">{t("travel")}</option>
            </select>
          </label>
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("startsOn")}
            <Input name="startsOn" type="date" required disabled={pending} />
          </label>
          <label className="flex flex-col gap-2 text-small font-semibold">
            {t("endsOn")}
            <Input name="endsOn" type="date" required disabled={pending} />
          </label>
          <Button type="submit" disabled={pending || !churches.length}>
            {t(pending ? "saving" : "submit")}
          </Button>
        </form>
      </section>
      {status && (
        <p role={status === "saved" ? "status" : "alert"} className="text-item">
          {t(status)}
        </p>
      )}
      <section
        aria-labelledby="absence-history-title"
        className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5"
      >
        <h2 id="absence-history-title" className="text-title font-bold">
          {t("history")}
        </h2>
        {!notices.length && <p className="text-item text-muted-foreground">{t("empty")}</p>}
        <ul className="flex flex-col divide-y divide-border">
          {notices.map((notice) => (
            <li key={notice.id} data-testid={notice.id} className="flex flex-col gap-2 py-3">
              <p className="text-item font-semibold">
                {t(notice.kind === "travel" ? "travel" : "absence")}
              </p>
              <p className="text-small">{notice.churchName}</p>
              <p className="text-small">
                {t("period", { start: date(notice.starts_on), end: date(notice.ends_on) })}
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => void change(() => cancelAbsenceNotice(notice.id))}
              >
                {t("cancel")}
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
