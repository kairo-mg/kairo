import Link from "next/link";
import { Button } from "@kairo/ui/components/button";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../lib/auth";
import { getCurrentCommunity } from "../lib/community";
import { getServerSupabase } from "../lib/supabase/server";
import { FormulaireAdmin } from "./admin/(espace)/formulaire-admin";
import { demanderDepartement, quitterDepartement } from "./departements/actions";

// L'accueil (V02-07) : sans fiche connectée dans cette communauté, on va à la connexion. Avec une fiche : un accueil
// MINIMAL (bonjour, déconnexion). Le vrai accueil de l'espace fidèle (verset, annonces, agenda) arrive en 0.6.0.
// V03-11 : les départements de son église, pour demander à en rejoindre un ou le quitter (la base applique la politique
// d'adhésion de l'église ; les demandes sont décidées par le responsable du département).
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

  const [t, td, supabase] = await Promise.all([
    getTranslations("fidele.accueil"),
    getTranslations("fidele.accueil.departements"),
    getServerSupabase(),
  ]);
  // Ce que la RLS laisse voir : les départements de ses églises, et SES adhésions
  const [{ data: departements }, { data: adhesions }] = supabase
    ? await Promise.all([
        supabase.from("departments").select("id, name").is("archived_at", null).order("name"),
        supabase
          .from("group_members")
          .select("group_id, status")
          .eq("group_type", "department")
          .in("status", ["pending", "active"]),
      ])
    : [{ data: [] }, { data: [] }];
  const { data: absenceChurches } = supabase
    ? await supabase.rpc("my_absence_churches", { p_community: community.id })
    : { data: [] };
  const ta = await getTranslations("fidele.absences");
  const statut = new Map((adhesions ?? []).map((a) => [a.group_id, a.status] as const));
  const messages = {
    succes: td("succes"),
    formulaire: td("technique"),
    refus: td("refus"),
    deja: td("deja"),
    lie: td("technique"),
    technique: td("technique"),
    enCours: td("enCours"),
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-safe">
      <div className="flex flex-col gap-4.5 pt-16 pb-8">
        <h1 className="text-display font-extrabold text-foreground">
          {t("bonjour", { prenom: person.firstName })}
        </h1>
        <p className="text-item leading-normal text-muted-foreground">
          {t("texte", { eglise: community.name })}
        </p>
        <form action="/auth/deconnexion" method="post">
          <Button type="submit" variant="outline" className="w-full">
            {t("deconnexion")}
          </Button>
        </form>
      </div>
      {!!absenceChurches?.length && (
        <Link
          href="/absences"
          className="flex min-h-button items-center rounded-card border border-border bg-card p-4 font-semibold text-primary"
        >
          {ta("title")}
        </Link>
      )}
      <section aria-labelledby="accueil-departements" className="flex flex-col gap-3 pb-10">
        <h2 id="accueil-departements" className="text-title font-bold text-foreground">
          {td("titre")}
        </h2>
        <p className="text-item leading-normal text-muted-foreground">{td("texte")}</p>
        {(departements ?? []).length === 0 ? (
          <p className="text-small text-muted-foreground">{td("aucun")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {(departements ?? []).map((d) => {
              const etat = statut.get(d.id);
              return (
                <li
                  key={d.id}
                  className="flex flex-col gap-2 rounded-card border border-border bg-card p-4"
                >
                  <span className="text-item font-semibold text-foreground">{d.name}</span>
                  {etat !== undefined && (
                    <span className="text-small text-muted-foreground">
                      {etat === "active" ? td("membre") : td("enAttente")}
                    </span>
                  )}
                  <FormulaireAdmin
                    action={etat === undefined ? demanderDepartement : quitterDepartement}
                    bouton={
                      etat === undefined
                        ? td("demander")
                        : etat === "active"
                          ? td("quitter")
                          : td("retirer")
                    }
                    boutonNom={
                      etat === undefined
                        ? td("demanderNom", { departement: d.name })
                        : etat === "active"
                          ? td("quitterNom", { departement: d.name })
                          : td("retirerNom", { departement: d.name })
                    }
                    variant={etat === undefined ? "default" : "outline"}
                    messages={messages}
                  >
                    <input type="hidden" name="departmentId" value={d.id} />
                  </FormulaireAdmin>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
