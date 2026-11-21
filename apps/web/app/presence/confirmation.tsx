"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@kairo/ui/components/button";
import Link from "next/link";
import { confirmAttendance, type AttendanceState } from "./actions";

export function AttendanceConfirmation({
  visitor,
  church,
  alreadyRecorded,
}: {
  visitor: boolean;
  church: string;
  alreadyRecorded: boolean;
}) {
  const t = useTranslations("fidele.presence");
  const [state, submit, pending] = useActionState(
    confirmAttendance,
    alreadyRecorded ? "alreadyRecorded" : ("ready" as AttendanceState),
  );
  if (state !== "ready" && state !== "unavailable")
    return (
      <p role="status" className="rounded-card bg-card p-5 text-item text-foreground">
        {t(state)}
      </p>
    );
  return (
    <form action={submit} className="flex flex-col gap-4">
      {state === "unavailable" && (
        <p role="alert" className="text-small text-destructive">
          {t("unavailable")}
        </p>
      )}
      {visitor && <p className="text-item text-foreground">{t("visitor", { church })}</p>}
      <input type="hidden" name="confirm" value="yes" />
      <div className="flex flex-wrap gap-2">
        <Link
          href="/"
          className="inline-flex h-button items-center justify-center rounded-button border border-border px-4 text-small text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("cancel")}
        </Link>
        <Button type="submit" disabled={pending} className="flex-1">
          {t(pending ? "saving" : visitor ? "confirmVisitor" : "confirm")}
        </Button>
      </div>
    </form>
  );
}
