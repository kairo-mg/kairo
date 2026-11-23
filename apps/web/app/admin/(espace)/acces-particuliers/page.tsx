import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { SensitiveAccessManager } from "./manager";
export default async function SensitiveAccessPage() {
  const [access, authority, db, t] = await Promise.all([
    verifierAccesAdmin(),
    getActiveChurchAuthority(),
    getServerSupabase(),
    getTranslations("admin.sensitiveAccess"),
  ]);
  if (!access.ok || !authority?.isPrincipalPastor || !db) notFound();
  const [candidates, rows] = await Promise.all([
    db.rpc("sensitive_access_candidates", { p_church: access.eglise.id }),
    db.rpc("sensitive_access_overview", { p_church: access.eglise.id }),
  ]);
  if (candidates.error || rows.error) notFound();
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <h1 className="text-display font-semibold">{t("title")}</h1>
      <p className="text-item text-muted-foreground">{t("help")}</p>
      <SensitiveAccessManager
        candidates={candidates.data ?? []}
        rows={rows.data ?? []}
        timezone={access.eglise.timezone}
        asOf={Date.parse(rows.data?.[0]?.observed_at ?? "1970-01-01T00:00:00Z")}
      />
    </div>
  );
}
