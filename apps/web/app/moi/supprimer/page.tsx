import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { getServerSupabase } from "../../../lib/supabase/server";
import { BarreFidele } from "../../barre-fidele";

// V06-26 · « Supprimer mon compte » (Loi 25, décision 16) : ce qui sera effacé, ce qui reste (les présences, sans nom),
// puis une DOUBLE confirmation : la case « je comprends » et le nom complet tapé. Le formulaire part vers une route
// (comme la déconnexion) qui supprime, envoie le courriel de confirmation, ferme la session et efface l'appareil.
// Une personne qui a un rôle ou des enfants à charge est d'abord dirigée vers son église.
const ERREURS = ["nom", "role", "enfants", "technique"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.supprimer");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function SupprimerPage({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string }>;
}) {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const person = await getCurrentPerson();
  if (person === null) redirect("/connexion");
  const [t, supabase] = await Promise.all([
    getTranslations("fidele.supprimer"),
    getServerSupabase(),
  ]);
  if (supabase === null) notFound();
  const { data } = await supabase.rpc("my_account_deletion_blockers", {
    p_community: community.id,
  });
  const blocage = data?.[0];
  const demande = (await searchParams).erreur;
  const erreur = ERREURS.find((e) => e === demande) ?? null;
  const bloque = blocage?.has_role ? "role" : blocage?.has_children ? "enfants" : null;

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <header className="flex items-center gap-2.5 pt-4">
          <Link
            href="/moi/reglages"
            aria-label={t("retour")}
            className="flex size-button shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="chevron-left" className="size-5" />
          </Link>
          <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
        </header>

        <section
          aria-labelledby="supprimer-quoi"
          className="flex flex-col gap-2 rounded-card border border-border bg-card p-4"
        >
          <h2 id="supprimer-quoi" className="text-title font-bold text-foreground">
            {t("quoi")}
          </h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-copy text-foreground">
            <li>{t("efface")}</li>
            <li>{t("reste")}</li>
            <li>{t("courriel")}</li>
            <li>{t("definitif")}</li>
          </ul>
          <p className="text-small text-muted-foreground">{t("avant")}</p>
          <Link
            href="/moi/donnees"
            className="text-small font-semibold text-primary underline underline-offset-2"
          >
            {t("telechargerAvant")}
          </Link>
        </section>

        {bloque !== null ? (
          <p
            role="status"
            className="rounded-card border border-border bg-card p-4 text-copy text-foreground"
          >
            {t(`bloque.${bloque}`, { eglise: community.name })}
          </p>
        ) : (
          <form
            action="/moi/supprimer/confirmer"
            method="post"
            className="flex flex-col gap-3 rounded-card border border-destructive/40 bg-card p-4"
          >
            {erreur !== null && (
              <p role="alert" className="text-copy font-semibold text-destructive">
                {t(`erreur.${erreur}`)}
              </p>
            )}
            <label className="flex items-start gap-3 text-copy text-foreground">
              <input
                type="checkbox"
                name="comprends"
                required
                className="mt-0.5 size-6 shrink-0 accent-destructive"
              />
              {t("comprends")}
            </label>
            <label className="flex flex-col gap-1.5 text-small font-semibold text-foreground">
              {t("confirmation", { nom: `${person.firstName} ${person.lastName}` })}
              <input
                name="confirmation"
                required
                autoComplete="off"
                maxLength={201}
                className="h-button rounded-lg border border-input bg-card px-3 text-copy font-normal"
              />
            </label>
            <button
              type="submit"
              className="inline-flex min-h-button items-center justify-center gap-2 rounded-lg bg-destructive px-4 font-semibold text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Icon name="trash" className="size-5" />
              {t("bouton")}
            </button>
            <Link
              href="/moi/reglages"
              className="text-center text-small font-semibold text-primary"
            >
              {t("annuler")}
            </Link>
          </form>
        )}
      </main>
      <BarreFidele />
    </>
  );
}
