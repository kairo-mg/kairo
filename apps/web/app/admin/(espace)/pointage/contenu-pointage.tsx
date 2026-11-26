import { serviceIdSchema, type checkinFilterSchema, type Community } from "@kairo/core";
import type { SessionClient } from "@kairo/db";
import { Button } from "@kairo/ui/components/button";
import { Input } from "@kairo/ui/components/input";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { AccesAdmin } from "../../../../lib/admin/acces";
import type { AdminChurch } from "../../../../lib/auth";
import { CardScanner } from "./card-scanner";
import { FamilyForm } from "./family-form";
import { LiveAttendance } from "./live-attendance";
import { OfflineCheckin } from "./offline-checkin";
import { loadAttendanceSummary } from "./summary-actions";

// Les filtres de l'adresse, déjà validés par page.tsx
type CheckinFilter = NonNullable<ReturnType<typeof checkinFilterSchema.safeParse>["data"]>;

// Lot P6 · P6-05 · Le contenu du pointage, rendu sous <Suspense> par page.tsx APRÈS les vérifications (rôle, module,
// filtres) : ce composant ne redirige jamais. Avant : cinq lectures l'une après l'autre ; ici deux étapes : les cultes
// (pour choisir le culte), puis EN MÊME TEMPS la recherche, le foyer choisi et le suivi en direct.
export async function ContenuPointage({
  db,
  church,
  filters,
  fiche,
  access,
  community,
}: {
  db: SessionClient;
  church: AdminChurch;
  filters: CheckinFilter;
  fiche: string | undefined;
  access: AccesAdmin;
  community: Community | null;
}) {
  const [t, { data: services }] = await Promise.all([
    getTranslations("admin.checkin"),
    db.rpc("attendance_services", { p_church: church.id }),
  ]);
  const service =
    (services ?? []).find((item) => item.id === filters.serviceId) ??
    (!filters.serviceId ? services?.[0] : undefined);
  const query = filters.query;
  const [{ data: people, error }, family, summary] = await Promise.all([
    service
      ? db.rpc("welcome_directory", { p_church: church.id, p_query: query })
      : Promise.resolve({ data: [], error: null }),
    service && fiche && serviceIdSchema.safeParse(fiche).success
      ? db
          .rpc("checkin_household", {
            p_church: church.id,
            p_service: service.id,
            p_membership: fiche,
          })
          .then((result) => (!result.error && result.data ? result.data : null))
      : Promise.resolve(null),
    service ? loadAttendanceSummary(service.id) : Promise.resolve(null),
  ]);
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-display font-semibold">{t("title")}</h1>
          <p className="text-small text-muted-foreground">
            {church.name}
            {service ? ` · ${service.title}` : ""}
          </p>
          {service && (
            <Link
              prefetch={false}
              href={`/admin/qr?culte=${service.id}`}
              className="inline-flex min-h-button items-center text-small text-primary underline"
            >
              {t("showQr")}
            </Link>
          )}
        </div>
        {service && <LiveAttendance key={service.id} serviceId={service.id} initial={summary} />}
      </header>
      <form className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-2 text-small font-semibold">
          {t("service")}
          <select
            name="culte"
            defaultValue={service?.id ?? ""}
            className="h-button rounded-field border border-input bg-background px-3 text-item"
          >
            <option value="">{t("chooseService")}</option>
            {(services ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-1 flex-col gap-2 text-small font-semibold">
          {t("search")}
          <Input name="q" defaultValue={query} maxLength={100} />
        </label>
        <Button type="submit">{t("searchButton")}</Button>
      </form>
      {!service ? (
        <p className="text-item text-muted-foreground">{t("noService")}</p>
      ) : (
        <>
          {access.ok && community && (
            <OfflineCheckin
              key={service.id}
              serviceId={service.id}
              sessionId={access.utilisateur.sessionId}
              scope={{
                communityId: community.id,
                userId: access.utilisateur.userId,
                churchId: church.id,
              }}
            />
          )}
          {service.is_open && <CardScanner key={service.id} serviceId={service.id} />}
          <section className="flex flex-col gap-3">
            <h2 className="text-title font-bold">{t("manualTitle")}</h2>
            <p className="text-small text-muted-foreground">{t("manualHelp")}</p>
            {family && fiche && (
              <FamilyForm
                key={`${service.id}:${fiche}`}
                serviceId={service.id}
                membershipId={fiche}
                people={family}
                canRecord={service.is_open}
              />
            )}
            {error && <p role="alert">{t("unavailable")}</p>}
            {!error && !people?.length && <p className="text-item">{t("empty")}</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(people ?? []).map((person) => (
                <Link
                  prefetch={false}
                  key={person.membership_id}
                  href={`/admin/pointage?culte=${service.id}&q=${encodeURIComponent(query)}&fiche=${person.membership_id}`}
                  className="flex min-h-button items-center rounded-card border border-border bg-card p-4 text-item font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0 break-words">
                    {person.first_name} {person.last_name}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
