import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminChurches } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { BoutonAnnuler, FormulaireInvitation } from "./formulaire-invitation";

// V02-09 · Inviter un responsable (super admin de l'église seulement) et voir les invitations en attente.
// Gabarit provisoire : la barre du haut et le menu arrivent avec V02-12, le choix de l'église avec V02-13 (d'ici là,
// la première église où la personne est super admin). Les dates sont affichées dans le FUSEAU DE L'ÉGLISE (règle 7).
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
  const eglises = await getAdminChurches();
  if (eglises.length === 0) redirect("/admin/connexion");

  const t = await getTranslations("admin.invitations");
  const eglise = eglises.find((e) => e.isSuperAdmin);
  const supabase = await getServerSupabase();
  const format = await getFormatter();

  // La RLS ne montre les invitations qu'au super admin de l'église
  const { data: enAttente } =
    eglise && supabase
      ? await supabase
          .from("invitations")
          .select("id, email, first_name, last_name, role, expires_at")
          .eq("church_id", eglise.id)
          .is("used_at", null)
          .is("revoked_at", null)
          .gt("expires_at", new Date().toISOString())
          .order("created_at", { ascending: true })
      : { data: [] };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 px-5 py-12">
      <Link
        href="/admin"
        className="text-small font-semibold text-primary underline underline-offset-4"
      >
        {t("retour")}
      </Link>
      <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
      {eglise === undefined ? (
        <p className="text-item text-muted-foreground">{t("reserve")}</p>
      ) : (
        <>
          <p className="text-item leading-normal text-muted-foreground">{t("texte")}</p>
          <FormulaireInvitation />
          <section aria-labelledby="invitations-en-attente" className="flex flex-col gap-3">
            <h2 id="invitations-en-attente" className="text-title font-bold text-foreground">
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
    </main>
  );
}
