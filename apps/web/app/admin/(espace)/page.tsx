import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";

// V02-08, V02-12 · Le tableau de bord de l'administration, encore vide : le gabarit (layout.tsx) apporte la barre du
// haut, le menu et la déconnexion. Ce que chaque rôle voit ensuite est décidé par la RLS : cette page ne montre aucune
// donnée.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.accueil");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function AdminPage() {
  const person = await getCurrentPerson();
  if (person === null) redirect("/admin/connexion");

  const t = await getTranslations("admin.accueil");
  return (
    <>
      <h1 className="text-display font-semibold text-foreground">{t("titre")}</h1>
      <section className="rounded-card border border-border bg-card p-6">
        <p className="text-item leading-normal text-muted-foreground">
          {t("texte", { prenom: person.firstName })}
        </p>
      </section>
    </>
  );
}
