import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../lib/auth";
import { getCurrentCommunity } from "../../lib/community";
import { getServerSupabase } from "../../lib/supabase/server";
import { FormulaireAdmin } from "../admin/(espace)/formulaire-admin";
import { BarreFidele } from "../barre-fidele";
import { marquerLue, toutMarquerLu } from "./actions";

// V06-04 · Le centre de notifications (la cloche de l'accueil, planche) : les messages de l'église reçus (V06-05) et,
// pour un responsable, les alertes d'absence de son périmètre (lot 14). Lu ou non lu ; « Tout marquer comme lu ».
// Le texte se construit ici, dans la langue de la personne : la base ne garde que la source de la notification.
// La page « Messages et annonces » (V06-09, lot 22) ouvrira le message complet.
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
  const person = await getCurrentPerson();
  if (person === null) redirect("/connexion");
  const [t, format, supabase] = await Promise.all([
    getTranslations("fidele.notifications"),
    getFormatter(),
    getServerSupabase(),
  ]);
  const { data } = supabase
    ? await supabase.rpc("my_notifications", { p_community: community.id })
    : { data: [] };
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
                  : t("absence", {
                      prenom: n.first_name ?? "",
                      nom: n.last_name ?? "",
                      count: n.weeks_absent ?? 0,
                    });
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
                      type: n.kind === "message" ? t("message") : t("suivi"),
                      date: format.dateTime(new Date(n.created_at), { dateStyle: "long" }),
                    })}
                  </span>
                  <p
                    className={`text-item text-foreground ${n.read_at === null ? "font-semibold" : ""}`}
                  >
                    {titre}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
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
      <BarreFidele />
    </>
  );
}
