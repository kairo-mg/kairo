"use client";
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
}: {
  serviceId: string;
  membershipId: string;
  people: Person[];
}) {
  const t = useTranslations("admin.checkin");
  const [state, submit, pending] = useActionState(recordFamily, { state: "ready" } as CheckinState);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      action={submit}
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5"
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
            disabled={pending || person.already_recorded || state.state === "recorded"}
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
            pending ||
            state.state === "recorded" ||
            people.every((person) => person.already_recorded)
          }
        >
          {t(pending ? "saving" : "record")}
        </Button>
      </div>
      {state.state !== "ready" && (
        <p role="status" className="text-small">
          {t(state.state)}
        </p>
      )}
      {state.state === "recorded" && (
        <Button type="button" variant="outline" onClick={() => window.location.reload()}>
          {t("refresh")}
        </Button>
      )}
    </form>
  );
}
