import { getFormatter, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getAttendanceScan } from "../../../lib/attendance-scan";
import { journaliserException } from "../../../lib/journal";
import { AttendanceConfirmation } from "./confirmation";
import { getPublicStorageUrl } from "@kairo/core";
import { getCurrentCommunity } from "../../../lib/community";
import { egliseDuFidele, egliseVisitee } from "../../../lib/fidele";
import { AccueilEgliseVisitee } from "./eglise-visitee";
import { COOKIE_ENTREE, ENTREE_UTILISEE } from "../../../lib/qr";
import { getServerSupabase } from "../../../lib/supabase/server";
import { OngletsPresence } from "./onglets-presence";

export default async function PresencePage({
  searchParams,
}: {
  searchParams: Promise<{ raison?: string | string[] }>;
}) {
  if (!(await getCurrentPerson())) redirect("/connexion?presence=oui");
  const t = await getTranslations("fidele.presence");
  const community = await getCurrentCommunity();
  const logo = community?.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;
  const scan = await getAttendanceScan().catch((error) => {
    journaliserException("presence.lecture", error, "scanned_service");
    return null;
  });
  // La lecture dédiée ne renvoie que les noms : aucune date de naissance ne quitte le serveur.
  const childrenResult = scan ? await scan.admin.rpc("scanned_children", scan.params) : null;
  const children = childrenResult?.error ? null : (childrenResult?.data ?? []);
  // Lot E1 · Sans scan valable : le scanner et « Ma carte » (planche « presence »). « Ce code a expiré » seulement si
  // un code a vraiment été scanné (cookie d'entrée présent, pas encore utilisé) ; sinon, rien n'a expiré.
  const entree = (await cookies()).get(COOKIE_ENTREE)?.value;
  // Un fidèle connecté qui a scanné hors d'un culte (entree/page.tsx) : on le lui dit, sans parler d'un code expiré
  const horsCulte = !scan && (await searchParams).raison === "hors-culte";
  const codeExpire = !scan && !horsCulte && entree !== undefined && entree !== ENTREE_UTILISEE;
  // « Mes derniers cultes » : les 5 dernières semaines de la série (my_streak), sa propre église
  const [supabase, format] = await Promise.all([getServerSupabase(), getFormatter()]);
  const eglise = supabase && community ? await egliseDuFidele(supabase, community.id) : null;
  const serie =
    supabase && eglise ? (await supabase.rpc("my_streak", { p_church: eglise })).data?.[0] : null;
  // Lot E5 · Visiteur dont le passage est enregistré : l'accueil de l'église visitée (la base vérifie le passage)
  const visitee =
    supabase && community && scan?.service.is_visitor && scan.service.already_recorded
      ? await egliseVisitee(supabase, community.id, scan.params.p_slug)
      : null;
  const semaines = (serie?.last_weeks ?? []).slice(-5);
  const fins = (serie?.last_week_ends ?? []).slice(-5);
  const jour = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return (
    <>
      <main className="mx-auto min-h-dvh w-full max-w-md px-5 pt-safe pb-tabbar">
        <div className="flex flex-col gap-4 pt-3 pb-6">
          <h1 className="text-page font-extrabold text-foreground">{t("title")}</h1>
          {scan && children !== null ? (
            <section
              className="flex flex-col gap-4 rounded-card border border-card-line bg-card p-5"
              aria-label={t("recognized")}
            >
              <p className="text-small font-semibold text-primary">{t("recognized")}</p>
              <div className="flex items-start gap-3">
                {logo && (
                  // Le nom est déjà affiché à côté ; le logo est décoratif et vient du thème de la communauté.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logo}
                    alt=""
                    width={44}
                    height={44}
                    className="size-11 shrink-0 rounded-xl object-cover"
                  />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <h2 className="text-title font-bold text-foreground">
                    {scan.service.church_name}
                  </h2>
                  <p className="text-item text-muted-foreground">{scan.service.service_title}</p>
                  <p data-testid="service-date" className="text-small text-muted-foreground">
                    {/* Lot V1b : écrite comme sur le téléphone (la région vient de i18n/request.ts) */}
                    {format.dateTime(new Date(scan.service.starts_at), {
                      dateStyle: "full",
                      timeStyle: "short",
                      timeZone: scan.service.timezone,
                    })}
                  </p>
                </div>
              </div>
              <AttendanceConfirmation
                childOptions={children}
                church={scan.service.church_name}
                visitor={scan.service.is_visitor}
                alreadyRecorded={scan.service.already_recorded}
              />
            </section>
          ) : (
            <>
              {horsCulte && (
                <p role="status" className="rounded-card bg-card p-4 text-item text-foreground">
                  {t("horsCulte")}
                </p>
              )}
              {codeExpire && (
                <p role="status" className="text-item text-muted-foreground">
                  {t("expired")}
                </p>
              )}
              <OngletsPresence />
            </>
          )}
          {visitee && <AccueilEgliseVisitee eglise={visitee} />}
          {semaines.length > 0 && (
            <section
              aria-labelledby="derniers-cultes"
              className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="derniers-cultes" className="text-title font-bold text-foreground">
                  {t("derniers")}
                </h2>
                <span className="text-small text-muted-foreground">
                  {t("derniersCompte", {
                    n: semaines.filter((s) => s === "present").length,
                    total: semaines.length,
                  })}
                </span>
              </div>
              <ol className="flex justify-between">
                {semaines.map((etat, i) => (
                  <li key={fins[i] ?? i} className="flex flex-col items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={`size-7 rounded-full ${etat === "present" ? "bg-primary" : "border-2 border-border"}`}
                    />
                    <span aria-hidden="true" className="text-meta text-muted-foreground">
                      {fins[i] ? jour(fins[i]) : ""}
                    </span>
                    <span className="sr-only">
                      {t(etat === "present" ? "semainePresente" : "semaineAbsente", {
                        date: fins[i] ? jour(fins[i]) : "",
                      })}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </main>
      {/* V06-01 : la barre d'onglets ; « Pointer ma présence » est son bouton central */}
    </>
  );
}
