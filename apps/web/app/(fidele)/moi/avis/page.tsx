import { EnTeteEcran } from "../../en-tete-ecran";
import { pageDOrigine } from "@kairo/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { FormulaireAdmin } from "../../../admin/(espace)/formulaire-admin";
import { envoyerAvisFidele } from "./actions";

// V08-02 · « Donner mon avis » (Réglages › Aide) pendant la bêta : un message court à l'église. L'écran d'où vient la
// personne (?depuis=) accompagne le message, pour que l'équipe retrouve le problème.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.avis");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function AvisPage({ searchParams }: Props) {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const person = await getCurrentPerson();
  if (person === null) redirect("/connexion");
  const [t, brut] = await Promise.all([getTranslations("fidele.avis"), searchParams]);
  const depuis = pageDOrigine(brut.depuis, "/moi/avis");
  const messages = {
    succes: t("fait"),
    formulaire: t("erreurFormulaire"),
    refus: t("erreur"),
    deja: t("trop"),
    lie: t("erreur"),
    technique: t("erreur"),
    enCours: t("enCours"),
  };
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-safe pb-tabbar">
      <EnTeteEcran titre={t("titre")} retour={{ href: "/moi/reglages", libelle: t("retour") }} />
      <p className="text-copy text-muted-foreground">{t("intro")}</p>
      <FormulaireAdmin action={envoyerAvisFidele} bouton={t("envoyer")} messages={messages}>
        <input type="hidden" name="page" value={depuis} />
        <label className="flex flex-col gap-1.5 text-item font-semibold text-foreground">
          {t("message")}
          <textarea
            name="message"
            required
            maxLength={2000}
            rows={6}
            className="rounded-card border border-input bg-card px-3 py-2.5 text-item font-normal text-foreground"
          />
          <span className="text-meta font-normal text-muted-foreground">{t("aideMessage")}</span>
        </label>
      </FormulaireAdmin>
    </main>
  );
}
