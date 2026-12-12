"use client";
import { useAnnonceResultat } from "../../../../lib/ui/annonce-resultat";
import { CorrectionForm } from "./correction-form";
import { useActionState, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@kairo/ui/components/button";
import { recordFamily, type CheckinState } from "./actions";

type Person = {
  person_id: string;
  first_name: string;
  last_name: string;
  already_recorded: boolean;
};
export function FamilyForm({
  serviceId,
  membershipId,
  people,
  canRecord = true,
}: {
  serviceId: string;
  membershipId: string;
  people: Person[];
  canRecord?: boolean;
}) {
  const t = useTranslations("admin.checkin");
  const [state, submit, pending] = useActionState(recordFamily, { state: "ready" } as CheckinState);
  const form = useRef<HTMLFormElement>(null);
  // Le résultat dans le bandeau de confirmation : vert si c'est enregistré, rouge sinon (et aussi sous le bouton)
  const bandeau = useAnnonceResultat(
    state,
    state.state === "ready" ? null : { texte: t(state.state), erreur: state.state === "error" },
  );
  return (
    <>
      <form
        ref={form}
        action={submit}
        className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5"
      >
        <h3 className="text-item font-semibold">{t("household")}</h3>
        <input type="hidden" name="serviceId" value={serviceId} />
        <input type="hidden" name="membershipId" value={membershipId} />
        {people.map((person) => (
          <label key={person.person_id} className="flex min-h-button items-center gap-3 text-item">
            <input
              name="people"
              type="checkbox"
              value={person.person_id}
              disabled={
                !canRecord || pending || person.already_recorded || state.state === "recorded"
              }
              defaultChecked={person.already_recorded}
              className="size-5 accent-primary"
            />
            {person.first_name} {person.last_name}
            {person.already_recorded ? ` · ${t("already")}` : ""}
          </label>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="outline"
            disabled={
              !canRecord ||
              pending ||
              state.state === "recorded" ||
              people.every((person) => person.already_recorded)
            }
            onClick={() => {
              form.current
                ?.querySelectorAll<HTMLInputElement>('input[name="people"]:not(:disabled)')
                .forEach((input) => {
                  input.checked = true;
                });
            }}
          >
            {t("selectHousehold")}
          </Button>
          <Button
            type="submit"
            disabled={
              !canRecord ||
              pending ||
              state.state === "recorded" ||
              people.every((person) => person.already_recorded)
            }
          >
            {t(pending ? "saving" : "record")}
          </Button>
        </div>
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
        {state.state === "recorded" && (
          <Button type="button" variant="outline" onClick={() => window.location.reload()}>
            {t("refresh")}
          </Button>
        )}
      </form>
      <div className="flex flex-col gap-2">
        {people.map((person) => (
          <CorrectionForm
            key={`${person.person_id}:${person.already_recorded}`}
            serviceId={serviceId}
            personId={person.person_id}
            present={person.already_recorded}
            name={`${person.first_name} ${person.last_name}`}
          />
        ))}
      </div>
    </>
  );
}
