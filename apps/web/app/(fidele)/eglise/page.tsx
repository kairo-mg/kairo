import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { egliseDuFideleEcran } from "../../../lib/fidele";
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
  // Lot P2 (suite) · La fiche et l'écran EN MÊME TEMPS : fidele_eglise rend, en UN appel, les départements de SON église
  // et le statut de SES adhésions (avant : la fiche, PUIS l'appartenance, les départements et les adhésions). La règle
  // du lot M est dans la fonction SQL : un pasteur ou un super admin lit les départements de toutes ses églises et
  // TOUTES les adhésions de l'église ; filtrés sur SON église et SA fiche, il ne voit pas « Membre » partout.
  const supabase = await getServerSupabase();
  const [person, ecran, t, td] = await Promise.all([
    getCurrentPerson(),
    supabase ? egliseDuFideleEcran(supabase, community.id) : Promise.resolve(null),
    getTranslations("fidele.eglise"),
    getTranslations("fidele.accueil.departements"),
  ]);
  if (person === null) redirect("/connexion");
  // Sans appartenance (ou réponse illisible) : aucune église, donc aucun département affiché
  const departements = ecran?.departments ?? [];
  const statut = new Map(
    departements.flatMap((d) => (d.status === null ? [] : [[d.id, d.status] as const])),
  );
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
