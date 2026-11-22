import { OfflineCheckin } from "./offline-checkin";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getCurrentCommunity } from "../../../../lib/community";
import { LiveAttendance } from "./live-attendance";
import { loadAttendanceSummary } from "./summary-actions";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { hasModule, serviceIdSchema, checkinFilterSchema } from "@kairo/core";
import { Input } from "@kairo/ui/components/input";
import { Button } from "@kairo/ui/components/button";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { CardScanner } from "./card-scanner";
import { FamilyForm } from "./family-form";

export default async function CheckinPage({
  searchParams,
}: {
  searchParams: Promise<{ culte?: string; q?: string; fiche?: string }>;
}) {
  const [authority, db, t, params] = await Promise.all([
    getActiveChurchAuthority(),
    getServerSupabase(),
    getTranslations("admin.checkin"),
    searchParams,
  ]);
  if (!authority || !db) redirect("/admin/connexion");
  if (
    !authority.isSuperAdmin &&
    !authority.roles.some((role) => role === "pastor" || role === "welcome")
  )
    notFound();
  const filters = checkinFilterSchema.safeParse({
    serviceId: params.culte || undefined,
    membershipId: params.fiche,
    query: params.q,
  });
  if (!filters.success) notFound();
  const church = authority.eglise;
  const { data: modules } = await db.rpc("church_modules", { p_church: church.id });
  if (
    !hasModule(
      (modules ?? []).filter((module) => module.enabled).map((module) => module.module_key),
      "presences",
    )
  )
    notFound();
  const { data: services } = await db.rpc("attendance_services", { p_church: church.id });
  const service =
    (services ?? []).find((item) => item.id === filters.data.serviceId) ??
    (!filters.data.serviceId ? services?.[0] : undefined);
  const query = filters.data.query;
  const { data: people, error } = service
    ? await db.rpc("welcome_directory", { p_church: church.id, p_query: query })
    : { data: [], error: null };
  let family = null;
  if (service && params.fiche && serviceIdSchema.safeParse(params.fiche).success) {
    const result = await db.rpc("checkin_household", {
      p_church: church.id,
      p_service: service.id,
      p_membership: params.fiche,
    });
    if (!result.error && result.data) family = result.data;
  }
  const summary = service ? await loadAttendanceSummary(service.id) : null;
  const [access, community] = await Promise.all([verifierAccesAdmin(), getCurrentCommunity()]);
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
            {family && params.fiche && (
              <FamilyForm
                key={`${service.id}:${params.fiche}`}
                serviceId={service.id}
                membershipId={params.fiche}
                people={family}
                canRecord={service.is_open}
              />
            )}
            {error && <p role="alert">{t("unavailable")}</p>}
            {!error && !people?.length && <p className="text-item">{t("empty")}</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(people ?? []).map((person) => (
                <Link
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
