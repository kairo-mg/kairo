import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { deciderDemande } from "./actions";

// V03-11 · Les demandes d'adhésion aux départements de l'église ACTIVE, en attente. La RLS montre au responsable de
// département les demandes de SON département (et leur auteur, in_scope) ; au pasteur et au super admin, toutes.
// La base décide (decide_department_request). Dates dans le fuseau de l'église (règle 7).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.demandes");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function DemandesPage() {
  const [autorite, supabase] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (autorite === null || supabase === null) redirect("/admin/connexion");
  const { eglise } = autorite;
  const [t, tf, format] = await Promise.all([
    getTranslations("admin.demandes"),
    getTranslations("admin.formulaires"),
    getFormatter(),
  ]);

  const [{ data: demandes }, { data: departements }] = await Promise.all([
    supabase
      .from("group_members")
      .select("id, membership_id, group_id, requested_at")
      .eq("church_id", eglise.id)
      .eq("group_type", "department")
      .eq("status", "pending")
      .order("requested_at", { ascending: true }),
    supabase.from("departments").select("id, name").eq("church_id", eglise.id),
  ]);
  const { data: liens } = await supabase
    .from("memberships")
    .select("id, person_id")
    .in(
      "id",
      (demandes ?? []).map((d) => d.membership_id),
    );
  const { data: fiches } = await supabase
    .from("persons")
    .select("id, first_name, last_name")
    .in(
      "id",
      (liens ?? []).map((l) => l.person_id),
    );
  const nomParPersonne = new Map(
    (fiches ?? []).map((f) => [f.id, `${f.first_name} ${f.last_name}`.trim()] as const),
  );
  const personneParAppartenance = new Map((liens ?? []).map((l) => [l.id, l.person_id] as const));
  const nomDuDepartement = new Map((departements ?? []).map((d) => [d.id, d.name] as const));
  const messages = {
    succes: "",
    formulaire: tf("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: tf("erreurTechnique"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  };

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
        <p className="text-copy text-muted-foreground">{t("texte")}</p>
      </div>
      <section className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5">
        {(demandes ?? []).length === 0 ? (
          <p className="text-item text-muted-foreground">{t("aucune")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {(demandes ?? []).map((d) => {
              const valeurs = {
                nom: nomParPersonne.get(personneParAppartenance.get(d.membership_id) ?? "") ?? "",
                departement: nomDuDepartement.get(d.group_id) ?? "",
              };
              return (
                <li
                  key={d.id}
                  className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-item font-semibold text-foreground">
                      {t("demande", valeurs)}
                    </span>
                    <span className="text-small text-muted-foreground">
                      {t("depuis", {
                        date: format.dateTime(new Date(d.requested_at), {
                          dateStyle: "long",
                          timeZone: eglise.timezone,
                        }),
                      })}
                    </span>
                  </div>
                  <span className="flex flex-wrap gap-2">
                    <FormulaireAdmin
                      action={deciderDemande}
                      bouton={t("accepter")}
                      boutonNom={t("accepterNom", valeurs)}
                      messages={{ ...messages, succes: t("succesAccepte", valeurs) }}
                      enLigne
                    >
                      <input type="hidden" name="requestId" value={d.id} />
                      <input type="hidden" name="decision" value="accepter" />
                    </FormulaireAdmin>
                    <FormulaireAdmin
                      action={deciderDemande}
                      bouton={t("refuser")}
                      boutonNom={t("refuserNom", valeurs)}
                      messages={{ ...messages, succes: t("succesRefuse", valeurs) }}
                      confirmation={{
                        bouton: t("confirmerRefus"),
                        boutonNom: t("confirmerRefusNom", valeurs),
                        annuler: tf("annuler"),
                      }}
                      variant="outline"
                      enLigne
                    >
                      <input type="hidden" name="requestId" value={d.id} />
                      <input type="hidden" name="decision" value="refuser" />
                    </FormulaireAdmin>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
