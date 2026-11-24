import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { NotificationList } from "./notification-list";
export default async function AbsenceAlertsPage() {
  const access = await verifierAccesAdmin(),
    authority = await getActiveChurchAuthority(),
    db = await getServerSupabase(),
    t = await getTranslations("admin.absenceAlerts");
  if (
    !access.ok ||
    !authority?.roles.some((role) => role === "pastor" || role === "tribe_leader") ||
    !db
  )
    notFound();
  const { data: enabled } = await db.rpc("has_module", {
    p_church: access.eglise.id,
    p_key: "pastoral_care",
  });
  if (!enabled) notFound();
  const { data, error } = await db.rpc("my_absence_notifications", { p_church: access.eglise.id });
  if (error) notFound();
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <h1 className="text-display font-semibold">{t("title")}</h1>
      <p className="text-item text-muted-foreground">{t("help")}</p>
      <NotificationList rows={data ?? []} />
    </div>
  );
}
