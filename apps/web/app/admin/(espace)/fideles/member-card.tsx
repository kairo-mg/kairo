"use client";

import { Button } from "@kairo/ui/components/button";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { createPortal } from "react-dom";
import { issueMemberCard, type CardState } from "./welcome-actions";

export function MemberCard({
  membershipId,
  name,
  church,
}: {
  membershipId: string;
  name: string;
  church: string;
}) {
  const t = useTranslations("admin.memberCard");
  const [state, submit, pending] = useActionState(issueMemberCard, { state: "ready" } as CardState);
  // Écran et impression partagent le même contenu : le nom et le QR ne peuvent pas diverger entre les deux.
  const cardContent =
    state.state === "issued" ? (
      <>
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-small font-semibold">{church}</p>
          <p className="break-words text-title font-semibold">{name}</p>
          <p className="text-meta text-muted-foreground">{t("caption")}</p>
        </div>
        {/* QR produit par qrcode, aucune donnée saisie interprétée comme du HTML. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={state.image}
          alt={t("qrAlt")}
          width={128}
          height={128}
          className="size-32 shrink-0"
        />
      </>
    ) : null;
  return (
    <section className="flex flex-col gap-4 rounded-card border border-card-line bg-card p-6">
      <h2 className="text-title font-semibold">{t("title")}</h2>
      <p className="text-small text-muted-foreground">{t("help")}</p>
      <form action={submit}>
        <input type="hidden" name="membershipId" value={membershipId} />
        <Button type="submit" disabled={pending}>
          {pending ? t("pending") : t("issue")}
        </Button>
      </form>
      {state.state === "error" && (
        <p role="alert" className="text-small text-destructive">
          {t("error")}
        </p>
      )}
      {state.state === "issued" && (
        <>
          <div className="member-card-screen flex items-center justify-between gap-3 rounded-card border border-border bg-background p-4">
            {cardContent}
          </div>
          {/* Le portail sort du conteneur défilant de l'administration : une seule carte, sans rognage à l'impression. */}
          {createPortal(
            <div className="member-card-print hidden items-center justify-between gap-3 rounded-card border border-border bg-background p-4 print:flex">
              {cardContent}
            </div>,
            document.body,
          )}
          <Button variant="outline" onClick={() => window.print()}>
            {t("print")}
          </Button>
        </>
      )}
    </section>
  );
}
