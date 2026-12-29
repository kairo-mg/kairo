"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, buttonVariants, toucheDe } from "@kairo/ui/components/button";
import Link from "next/link";
import { confirmAttendance, type AttendanceState } from "./actions";

export function AttendanceConfirmation({
  visitor,
  church,
  alreadyRecorded,
  childOptions = [],
}: {
  visitor: boolean;
  church: string;
  alreadyRecorded: boolean;
  childOptions?: {
    person_id: string;
    first_name: string;
    last_name: string;
    already_recorded: boolean;
  }[];
}) {
  const t = useTranslations("fidele.presence");
  const tn = useTranslations("fidele.navigation");
  const [state, submit, pending] = useActionState(
    confirmAttendance,
    alreadyRecorded && !childOptions.some((child) => !child.already_recorded)
      ? "alreadyRecorded"
      : ("ready" as AttendanceState),
  );
  // Lot E5 · Le passage du visiteur est enregistré : la page relit l'église visitée (son accueil s'affiche dessous)
  const router = useRouter();
  const passageEnregistre = visitor && state === "recorded";
  useEffect(() => {
    if (passageEnregistre) router.refresh();
  }, [passageEnregistre, router]);
  // Lot B (audit) · Après le scan, le fidèle n'est jamais bloqué : un bouton le ramène à l'accueil (l'application
  // installée n'a pas de bouton « Précédent »)
  if (state !== "ready" && state !== "unavailable")
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="rounded-card bg-card p-5 text-item text-foreground">
          {t(state)}
        </p>
        <Link
          href="/"
          data-touche={toucheDe("outline")}
          className={buttonVariants({ variant: "outline", className: "w-full" })}
        >
          {tn("retourAccueil")}
        </Link>
      </div>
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
      {childOptions.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-item font-semibold text-foreground">{t("children")}</legend>
          {childOptions.map((child) => (
            <label
              key={child.person_id}
              className="flex min-h-button items-center gap-3 text-item text-foreground"
            >
              <input
                type="checkbox"
                name="children"
                value={child.person_id}
                disabled={pending || child.already_recorded}
                defaultChecked={child.already_recorded}
                className="size-5 accent-primary"
              />
              <span>
                {child.first_name} {child.last_name}
                {child.already_recorded ? ` · ${t("childAlreadyRecorded")}` : ""}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2">
        <Link
          href="/"
          data-touche="contour"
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
