import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import {
  appartenanceDuFideleConnecte,
  FUSEAU_DE_REPLI,
  fuseauDeLEgliseDuFidele,
} from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { FormulaireAdmin } from "../../admin/(espace)/formulaire-admin";
import { marquerLue, toutMarquerLu } from "./actions";

// V06-04 · Le centre de notifications (la cloche de l'accueil, planche) : les messages de l'église reçus (V06-05) et,
// pour un responsable, les alertes d'absence de son périmètre (lot 14). Lu ou non lu ; « Tout marquer comme lu ».
// Le texte se construit ici, dans la langue de la personne : la base ne garde que la source de la notification.
// Lot 22 · Un message mène au message complet (V06-09) ; le direct (V06-12) à la page Direct ; le rappel d'anniversaire
// (V06-10, responsables de tribu et de département) dit seulement le nom et le jour, jamais l'âge.
// Lot 24 · Les avis d'accès sensible (décision 21 : accès aux notes ou aux dons, rôle sensible), à la personne concernée
// et au pasteur principal ; ils arrivent aussi sur le téléphone (V06-18) et ne se désactivent pas.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.notifications");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function NotificationsPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");
  const [t, format, supabase] = await Promise.all([
    getTranslations("fidele.notifications"),
    getFormatter(),
    getServerSupabase(),
  ]);
  // Les notifications et le fuseau de SON église (pour la date) en même temps
  const [{ data }, { timeZone }] = supabase
    ? await Promise.all([
        supabase.rpc("my_notifications", { p_community: community.id }),
        fuseauDeLEgliseDuFidele(supabase, community.id),
      ])
    : [{ data: [] }, { timeZone: FUSEAU_DE_REPLI }];
  const notifications = data ?? [];
  const nonLues = notifications.filter((n) => n.read_at === null).length;
  const messages = {
    succes: t("fait"),
    formulaire: t("erreur"),
    refus: t("erreur"),
    deja: t("erreur"),
    lie: t("erreur"),
    technique: t("erreur"),
    enCours: t("enCours"),
  };

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <div className="flex flex-wrap items-end justify-between gap-3 pt-4">
          <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
          {nonLues > 0 && (
            <FormulaireAdmin
              action={toutMarquerLu}
              bouton={t("toutLu")}
              variant="outline"
              enLigne
              messages={messages}
            >
              {null}
            </FormulaireAdmin>
          )}
        </div>
        {notifications.length === 0 ? (
          <p className="text-item text-muted-foreground">{t("vide")}</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {notifications.map((n) => {
              const titre =
                n.kind === "message"
                  ? (n.message_title ?? "")
                  : n.kind === "live"
                    ? t("direct", { plateformes: format.list(n.live_platforms ?? []) })
                    : n.kind === "access_notice"
                      ? t(
                          n.notice_action === "revoked" ? "avis.accesRetire" : "avis.accesAccorde",
                          {
                            nom: n.notice_subject ?? "",
                            portee: n.notice_scope ?? "",
                          },
                        )
                      : n.kind === "role_notice"
                        ? t("avis.roleAttribue", {
                            nom: n.notice_subject ?? "",
                            role: n.notice_role ?? "",
                          })
                        : n.kind === "birthday"
                          ? t("anniversaire", {
                              prenom: n.first_name ?? "",
                              nom: n.last_name ?? "",
                              // Une date civile (sans heure) : lue en UTC pour ne jamais glisser d'un jour
                              jour: format.dateTime(new Date(`${n.birthday_on ?? ""}T00:00:00Z`), {
                                day: "numeric",
                                month: "long",
                                timeZone: "UTC",
                              }),
                            })
                          : t("absence", {
                              prenom: n.first_name ?? "",
                              nom: n.last_name ?? "",
                              count: n.weeks_absent ?? 0,
                            });
              const type =
                n.kind === "message"
                  ? t("message")
                  : n.kind === "live"
                    ? t("typeDirect")
                    : n.kind === "access_notice" || n.kind === "role_notice"
                      ? t("typeAvis")
                      : n.kind === "birthday"
                        ? t("typeAnniversaire")
                        : t("suivi");
              return (
                <li
                  key={n.id}
                  className={`flex flex-col gap-2 rounded-card border p-4 ${n.read_at === null ? "border-primary bg-card" : "border-border bg-card"}`}
                >
                  <span className="flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
                    {n.read_at === null && (
                      <span className="rounded-full bg-primary px-2 py-0.5 font-semibold text-primary-foreground">
                        {t("nouvelle")}
                      </span>
                    )}
                    {t("source", {
                      type,
                      date: format.dateTime(new Date(n.created_at), {
                        dateStyle: "long",
                        timeZone,
                      }),
                    })}
                  </span>
                  <p
                    className={`text-item text-foreground ${n.read_at === null ? "font-semibold" : ""}`}
                  >
                    {titre}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    {n.kind === "message" && n.message_id && (
                      <Link
                        href={`/messages/${n.message_id}`}
                        className="inline-flex min-h-button items-center font-semibold text-primary hover:underline"
                      >
                        {t("lireMessage")}
                      </Link>
                    )}
                    {n.kind === "live" && (
                      <Link
                        href="/direct"
                        className="inline-flex min-h-button items-center font-semibold text-primary hover:underline"
                      >
                        {t("ouvrirDirect")}
                      </Link>
                    )}
                    {n.kind === "absence_alert" && n.membership_id && (
                      <Link
                        href={`/admin/fideles/${n.membership_id}`}
                        className="inline-flex min-h-button items-center font-semibold text-primary hover:underline"
                      >
                        {t("ouvrirFiche")}
                      </Link>
                    )}
                    {n.read_at === null && (
                      <FormulaireAdmin
                        action={marquerLue}
                        bouton={t("marquerLu")}
                        boutonNom={t("marquerLuNom", { titre })}
                        variant="outline"
                        enLigne
                        messages={messages}
                      >
                        <input type="hidden" name="notificationId" value={n.id} />
                      </FormulaireAdmin>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
