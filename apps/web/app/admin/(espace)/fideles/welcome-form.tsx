"use client";

import { CONSENT_VERSION } from "@kairo/core";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState } from "react";
import { createWelcomeMembership, type WelcomeState } from "./welcome-actions";

export function WelcomeForm() {
  const t = useTranslations("admin.welcome");
  const consent = useTranslations("fidele.inscription.consentement");
  const [state, submit, pending] = useActionState(createWelcomeMembership, {
    state: "ready",
  } as WelcomeState);
  // Le résultat reste annoncé avant la navigation, qui appartient au client plutôt qu'à la Server Action.
  if (state.state === "created")
    return (
      <div role="status" className="flex flex-col gap-4">
        <p>{t("created")}</p>
        <Link
          prefetch={false}
          className="flex min-h-button items-center font-semibold text-primary underline"
          href={`/admin/fideles/${state.membershipId}`}
        >
          {t("open")}
        </Link>
      </div>
    );
  return (
    <form action={submit} className="flex max-w-xl flex-col gap-4">
      <label className="flex flex-col gap-1 text-small font-semibold">
        {t("firstName")}
        <Input name="firstName" required maxLength={100} autoComplete="given-name" />
      </label>
      <label className="flex flex-col gap-1 text-small font-semibold">
        {t("lastName")}
        <Input name="lastName" required maxLength={100} autoComplete="family-name" />
      </label>
      <label className="flex flex-col gap-1 text-small font-semibold">
        {t("sex")}
        <select
          name="sex"
          required
          className="h-button rounded-field border border-input bg-background px-3"
        >
          <option value="female">{t("female")}</option>
          <option value="male">{t("male")}</option>
        </select>
      </label>
      <p className="text-small text-muted-foreground">{consent(CONSENT_VERSION)}</p>
      <input type="hidden" name="consentVersion" value={CONSENT_VERSION} />
      <label className="flex min-h-button items-center gap-3 text-item">
        <input
          type="checkbox"
          name="consent"
          value="oui"
          required
          className="size-5 shrink-0 accent-primary"
        />
        {t("consent")}
      </label>
      {state.state === "error" && (
        <p role="alert" className="text-small text-destructive">
          {t("error")}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? t("pending") : t("create")}
      </Button>
      <Link
        prefetch={false}
        href="/admin/fideles"
        className="flex min-h-button items-center text-primary underline"
      >
        {t("back")}
      </Link>
    </form>
  );
}
