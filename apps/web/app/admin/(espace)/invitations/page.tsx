import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { getActiveChurch } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { BoutonAnnuler, FormulaireInvitation } from "./formulaire-invitation";

// V02-09 · Inviter un responsable (super admin de l'église seulement) et voir les invitations en attente.
// Dans le gabarit de l'administration (V02-12), pour l'église ACTIVE (choisie avec V02-13) : la personne doit y être
// super admin. Les dates sont affichées dans le FUSEAU DE L'ÉGLISE (règle 7).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.invitations");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function InvitationsPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const active = await getActiveChurch();
  if (active === null) redirect("/admin/connexion");

  const t = await getTranslations("admin.invitations");
  const eglise = active.isSuperAdmin ? active : undefined;
  const supabase = await getServerSupabase();
  const format = await getFormatter();

  // La RLS ne montre les invitations qu'au super admin de l'église. Lot R2 : en même temps, l'église a-t-elle un pasteur
  // principal ? Sans lui, les rôles sensibles ne peuvent être donnés par personne (décision 21) : on le rappelle ici.
  const [{ data: enAttente }, { data: principal }] =
    eglise && supabase
      ? await Promise.all([
          supabase
            .from("invitations")
            .select("id, email, first_name, last_name, role, expires_at")
            .eq("church_id", eglise.id)
            .is("used_at", null)
            .is("revoked_at", null)
            .gt("expires_at", new Date().toISOString())
            .order("created_at", { ascending: true }),
          supabase
            .from("member_roles")
            .select("id")
            .eq("church_id", eglise.id)
            .eq("is_lead", true)
            .is("archived_at", null)
            .limit(1)
            .maybeSingle(),
        ])
      : [{ data: [] }, { data: null }];

  return (
    <>
      <h1 className="text-display font-medium text-foreground">{t("titre")}</h1>
      {eglise === undefined ? (
        <section className="rounded-card border border-card-line bg-card p-5">
          <p className="text-item text-muted-foreground">{t("reserve")}</p>
        </section>
      ) : (
        <>
          <section className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5">
            <p className="text-item leading-normal text-muted-foreground">{t("texte")}</p>
            {principal === null && (
              <p
                data-sans-principal=""
                className="rounded-field border border-warning bg-warning/10 p-3 text-small leading-normal text-foreground"
              >
                {t("sansPrincipal")}
              </p>
            )}
            <FormulaireInvitation />
          </section>
          <section
            aria-labelledby="invitations-en-attente"
            className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5"
          >
            <h2 id="invitations-en-attente" className="text-title font-semibold text-foreground">
              {t("enAttente")}
            </h2>
            {(enAttente ?? []).length === 0 ? (
              <p className="text-small text-muted-foreground">{t("aucune")}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {(enAttente ?? []).map((invitation) => {
                  const nom = `${invitation.first_name} ${invitation.last_name}`;
                  return (
                    <li
                      key={invitation.id}
                      className="flex flex-col gap-3 rounded-card border border-border p-4 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="flex flex-col gap-1">
                        <span className="text-item font-semibold text-foreground">{nom}</span>
                        <span className="text-small text-muted-foreground">{invitation.email}</span>
                        <span className="text-meta text-muted-foreground">
                          {t("expire", {
                            date: format.dateTime(new Date(invitation.expires_at), {
                              dateStyle: "long",
                              timeStyle: "short",
                              timeZone: eglise.timezone,
                            }),
                          })}
                        </span>
                      </div>
                      <BoutonAnnuler id={invitation.id} nom={nom} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}
