import { Button } from "@kairo/ui/components/button";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../lib/auth";
import { getCurrentCommunity } from "../lib/community";
import { seDeconnecter } from "./actions/session";

// L'accueil (V02-07) : sans fiche connectée dans cette communauté, on va à la connexion. Avec une fiche : un accueil
// MINIMAL (bonjour, déconnexion). Le vrai accueil de l'espace fidèle (verset, annonces, agenda) arrive en 0.6.0.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.accueil");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function HomePage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const person = await getCurrentPerson();
  if (person === null) redirect("/connexion");

  const t = await getTranslations("fidele.accueil");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-safe">
      <div className="flex flex-col gap-4.5 pt-16 pb-8">
        <h1 className="text-display font-extrabold text-foreground">
          {t("bonjour", { prenom: person.firstName })}
        </h1>
        <p className="text-item leading-normal text-muted-foreground">
          {t("texte", { eglise: community.name })}
        </p>
        <form action={seDeconnecter}>
          <Button type="submit" variant="outline" className="w-full">
            {t("deconnexion")}
          </Button>
        </form>
      </div>
    </main>
  );
}
