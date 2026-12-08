import { unsubscribeTokenSchema } from "@kairo/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getCurrentCommunity } from "../../lib/community";
import { FormulaireDesabonnement } from "./formulaire";

// V06-08 · La page du lien de désabonnement d'un courriel d'annonce (LCAP) : accessible sans connexion. Un lien mal formé
// reçoit tout de suite « pas valable » ; un lien bien formé, un bouton de confirmation (la base vérifie la signature).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.desabonnement");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

type Props = { searchParams: Promise<{ t?: string | string[] }> };

export default async function DesabonnementPage({ searchParams }: Props) {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const { t: brut } = await searchParams;
  const jeton = unsubscribeTokenSchema.safeParse(brut);
  const t = await getTranslations("fidele.desabonnement");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4.5 px-5 pt-safe pb-safe">
      <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
      {jeton.success ? (
        <FormulaireDesabonnement jeton={jeton.data} />
      ) : (
        <p role="alert" className="text-item text-foreground">
          {t("invalide")}
        </p>
      )}
    </main>
  );
}
