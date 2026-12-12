import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { deciderInscription } from "./actions";

// Décision 36 · Les demandes d'inscription faites par le QR IMPRIMÉ, en attente, pour l'église ACTIVE. La RLS les
// montre à l'accueil, au pasteur et au super admin seulement ; la base décide (review_registration_request). Aucune fiche
// n'existe avant la validation. Dates dans le fuseau de l'église (règle 7).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.inscriptions");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function InscriptionsPage() {
  const [autorite, supabase] = await Promise.all([getActiveChurchAuthority(), getServerSupabase()]);
  if (autorite === null || supabase === null) redirect("/admin/connexion");
  const { eglise } = autorite;
  const [t, tf, format] = await Promise.all([
    getTranslations("admin.inscriptions"),
    getTranslations("admin.formulaires"),
    getFormatter(),
  ]);
  const { data: demandes } = await supabase
    .from("registration_requests")
    .select("id, first_name, last_name, email, phone, status, children, created_at")
    .eq("church_id", eglise.id)
    .is("decision", null)
    .order("created_at", { ascending: true });
  const messages = {
    succes: "",
    formulaire: tf("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: t("deja"),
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
              const nom = `${d.first_name} ${d.last_name}`.trim();
              const enfants = Array.isArray(d.children) ? d.children.length : 0;
              return (
                <li
                  key={d.id}
                  className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-item font-semibold break-words text-foreground">
                      {nom}
                    </span>
                    <span className="text-small break-all text-muted-foreground">
                      {d.email ?? d.phone}
                    </span>
                    <span className="text-small text-muted-foreground">
                      {t("details", {
                        statut: t(d.status === "visitor" ? "visiteur" : "nouveau"),
                        n: enfants,
                        date: format.dateTime(new Date(d.created_at), {
                          dateStyle: "long",
                          timeStyle: "short",
                          timeZone: eglise.timezone,
                        }),
                      })}
                    </span>
                  </div>
                  <span className="flex flex-wrap gap-2">
                    <FormulaireAdmin
                      action={deciderInscription}
                      bouton={t("valider")}
                      boutonNom={t("validerNom", { nom })}
                      messages={{ ...messages, succes: t("succesValide", { nom }) }}
                      enLigne
                    >
                      <input type="hidden" name="requestId" value={d.id} />
                      <input type="hidden" name="decision" value="valider" />
                    </FormulaireAdmin>
                    <FormulaireAdmin
                      action={deciderInscription}
                      bouton={t("refuser")}
                      boutonNom={t("refuserNom", { nom })}
                      messages={{ ...messages, succes: t("succesRefuse", { nom }) }}
                      confirmation={{
                        bouton: t("confirmerRefus"),
                        boutonNom: t("confirmerRefusNom", { nom }),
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
