import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { appartenanceDuFidele } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { FormulaireAdmin } from "../../admin/(espace)/formulaire-admin";
import { demanderDepartement, quitterDepartement } from "../../departements/actions";

// V06-01 · « Mon église » (onglet de la barre du bas). Pour l'instant : les départements de son église, pour demander à
// en rejoindre un ou le quitter (V03-11, déplacés de l'accueil). La base applique la politique d'adhésion de l'église ;
// les demandes sont décidées par le responsable du département. La tribu, le direct et les programmes s'ajoutent avec
// leurs tâches de la 0.6.0.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.eglise");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function EglisePage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const person = await getCurrentPerson();
  if (person === null) redirect("/connexion");

  const [t, td, supabase] = await Promise.all([
    getTranslations("fidele.eglise"),
    getTranslations("fidele.accueil.departements"),
    getServerSupabase(),
  ]);
  // Les départements de SON église et SES adhésions. La RLS ne suffit pas à l'affichage : un pasteur ou un super admin
  // lit les départements de toutes ses églises et TOUTES les adhésions de l'église ; il verrait « Membre » partout.
  // Les trois lectures partent EN MÊME TEMPS (un seul aller-retour) : son appartenance, les départements que la RLS
  // laisse voir (avec leur église), et SES adhésions, filtrées sur SA fiche par la jointure vers memberships. Le filtre
  // par église se fait ensuite ici, une fois l'appartenance connue.
  const [moi, { data: tousDepartements }, { data: sesAdhesions }] = supabase
    ? await Promise.all([
        appartenanceDuFidele(supabase, community.id),
        supabase
          .from("departments")
          .select("id, name, church_id")
          .is("archived_at", null)
          .order("name"),
        supabase
          .from("group_members")
          .select("group_id, status, membership_id, memberships!inner(person_id)")
          .eq("memberships.person_id", person.id)
          .eq("group_type", "department")
          .in("status", ["pending", "active"]),
      ])
    : [null, { data: [] }, { data: [] }];
  // Sans appartenance : aucune église, donc aucun département affiché
  const departements =
    moi === null ? [] : (tousDepartements ?? []).filter((d) => d.church_id === moi.eglise);
  const idsDepartements = new Set(departements.map((d) => d.id));
  // Seulement les adhésions de CETTE appartenance, à un département de CETTE église (comme avant)
  const adhesions = (sesAdhesions ?? []).filter(
    (a) => a.membership_id === moi?.appartenance && idsDepartements.has(a.group_id),
  );
  const statut = new Map(adhesions.map((a) => [a.group_id, a.status] as const));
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
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <h1 className="pt-4 text-display font-extrabold text-foreground">{t("titre")}</h1>
        <section aria-labelledby="accueil-departements" className="flex flex-col gap-3">
          <h2 id="accueil-departements" className="text-title font-bold text-foreground">
            {td("titre")}
          </h2>
          <p className="text-item leading-normal text-muted-foreground">{td("texte")}</p>
          {departements.length === 0 ? (
            <p className="text-small text-muted-foreground">{td("aucun")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {departements.map((d) => {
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
    </>
  );
}
