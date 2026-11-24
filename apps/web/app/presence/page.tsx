import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getCurrentPerson } from "../../lib/auth";
import { getAttendanceScan } from "../../lib/attendance-scan";
import { journaliserException } from "../../lib/journal";
import { AttendanceConfirmation } from "./confirmation";
import { getPublicStorageUrl } from "@kairo/core";
import { BarreFidele } from "../barre-fidele";
import { getCurrentCommunity } from "../../lib/community";

export default async function PresencePage() {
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
  return (
    <>
      <main className="mx-auto min-h-dvh w-full max-w-md px-5 pt-safe pb-tabbar">
        <div className="flex flex-col gap-4.5 py-6">
          <h1 className="text-display font-extrabold text-foreground">{t("title")}</h1>
          {scan && children !== null ? (
            <section
              className="flex flex-col gap-4 rounded-card border border-border bg-card p-5"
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
                    {new Intl.DateTimeFormat("fr-CA", {
                      dateStyle: "full",
                      timeStyle: "short",
                      timeZone: scan.service.timezone,
                    }).format(new Date(scan.service.starts_at))}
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
            <p role="status" className="text-item text-muted-foreground">
              {t("expired")}
            </p>
          )}
        </div>
      </main>
      {/* V06-01 : la barre d'onglets ; « Pointer ma présence » est son bouton central */}
      <BarreFidele />
    </>
  );
}
