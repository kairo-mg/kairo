import type { SessionClient } from "@kairo/db";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { FUSEAU_DE_REPLI, fuseauDeLEgliseDuFidele } from "../../../lib/fidele";
import { FormulaireAdmin } from "../../admin/(espace)/formulaire-admin";
import { marquerLue, toutMarquerLu } from "./actions";

// Lot P3 (suite) · Le centre de notifications, rendu sous <Suspense> par page.tsx APRÈS les vérifications (communauté,
// fiche) : ces composants ne redirigent jamais. Les notifications et le fuseau de SON église (pour la date) sont lus EN
// MÊME TEMPS, lancés par la page en même temps que la fiche ; le bouton « Tout marquer comme lu » (dans l'en-tête, à
// côté du titre, comme sur la planche) et la liste attendent la MÊME lecture.
export function lireNotifications(supabase: SessionClient | null, communityId: string) {
  return supabase
    ? Promise.all([
        supabase.rpc("my_notifications", { p_community: communityId }),
        fuseauDeLEgliseDuFidele(supabase, communityId),
      ])
    : Promise.resolve([{ data: [] }, { timeZone: FUSEAU_DE_REPLI }] as const);
}
type Lecture = ReturnType<typeof lireNotifications>;

async function preparer(lecture: Lecture) {
  const [[{ data }, { timeZone }], t, format] = await Promise.all([
    lecture,
    getTranslations("fidele.notifications"),
    getFormatter(),
  ]);
  const notifications = data ?? [];
  const messages = {
    succes: t("fait"),
    formulaire: t("erreur"),
    refus: t("erreur"),
    deja: t("erreur"),
    lie: t("erreur"),
    technique: t("erreur"),
    enCours: t("enCours"),
  };

  return { notifications, timeZone, t, format, messages };
}

export async function BoutonToutLu({ lecture }: { lecture: Lecture }) {
  const { notifications, t, messages } = await preparer(lecture);
  const nonLues = notifications.filter((n) => n.read_at === null).length;
  return (
    <>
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
    </>
  );
}

export async function ContenuNotifications({ lecture }: { lecture: Lecture }) {
  const { notifications, timeZone, t, format, messages } = await preparer(lecture);
  return (
    <>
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
                    ? t(n.notice_action === "revoked" ? "avis.accesRetire" : "avis.accesAccorde", {
                        nom: n.notice_subject ?? "",
                        portee: n.notice_scope ?? "",
                      })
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
                      prefetch={false}
                      href={`/messages/${n.message_id}`}
                      className="inline-flex min-h-button items-center font-semibold text-primary hover:underline"
                    >
                      {t("lireMessage")}
                    </Link>
                  )}
                  {n.kind === "live" && (
                    <Link
                      prefetch={false}
                      href="/direct"
                      className="inline-flex min-h-button items-center font-semibold text-primary hover:underline"
                    >
                      {t("ouvrirDirect")}
                    </Link>
                  )}
                  {n.kind === "absence_alert" && n.membership_id && (
                    <Link
                      prefetch={false}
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
    </>
  );
}
