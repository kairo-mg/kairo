"use client";
import { useAnnonceResultat } from "../../../../lib/ui/annonce-resultat";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { correctAttendance } from "./correction-actions";
import type { CheckinState } from "./actions";

export function CorrectionForm({
  serviceId,
  personId,
  present,
  name,
}: {
  serviceId: string;
  personId: string;
  present: boolean;
  name: string;
}) {
  const t = useTranslations("admin.attendanceLive");
  const [state, submit, pending] = useActionState(
    async (previous: CheckinState, form: FormData) => {
      const result = await correctAttendance(previous, form);
      if (result.state === "recorded") window.dispatchEvent(new Event("kairo:attendance-changed"));
      return result;
    },
    { state: "ready" } as CheckinState,
  );
  // Le résultat dans le bandeau de confirmation : vert si c'est corrigé, rouge sinon (et aussi sous le bouton)
  const bandeau = useAnnonceResultat(
    state,
    state.state === "ready" ? null : { texte: t(state.state), erreur: state.state === "error" },
  );
  return (
    <details className="rounded-card border border-border p-3">
      <summary className="flex min-h-button cursor-pointer items-center text-small font-semibold">
        <span className="min-w-0 break-words">
          {t(present ? "removePerson" : "addPerson", { name })}
        </span>
      </summary>
      <form action={submit} className="flex flex-col gap-3 pt-3">
        <input type="hidden" name="serviceId" value={serviceId} />
        <input type="hidden" name="personId" value={personId} />
        <input type="hidden" name="present" value={present ? "no" : "yes"} />
        <label className="flex flex-col gap-2 text-small">
          {t("reason")}
          <Input name="reason" required minLength={3} maxLength={500} />
        </label>
        <p className="text-small text-muted-foreground">{t("auditHelp")}</p>
        <Button type="submit" disabled={pending || state.state === "recorded"}>
          {t(pending ? "saving" : "confirm")}
        </Button>
        {state.state === "error" ? (
          <p role="alert" className="text-small text-destructive">
            {t(state.state)}
          </p>
        ) : (
          state.state === "recorded" &&
          !bandeau && (
            <p role="status" className="text-small text-success">
              {t(state.state)}
            </p>
          )
        )}
      </form>
    </details>
  );
}
