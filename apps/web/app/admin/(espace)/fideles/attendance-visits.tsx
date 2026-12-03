import { getTranslations } from "next-intl/server";
import { getServerSupabase } from "../../../../lib/supabase/server";

export async function AttendanceVisits({
  churchId,
  membershipId,
}: {
  churchId: string;
  membershipId: string;
}) {
  const [db, t] = await Promise.all([
    getServerSupabase(),
    getTranslations("admin.attendanceVisits"),
  ]);
  if (!db) return null;
  const { data, error } = await db.rpc("attendance_visits", {
    p_church: churchId,
    p_membership: membershipId,
  });
  // Un module fermé ou un périmètre refusé ne révèle ni visite ni existence d’une autre église.
  if (error || !data?.length) return null;
  return (
    <section className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5">
      <h2 className="text-title font-semibold">{t("title")}</h2>
      <ul className="flex flex-col gap-2 text-item">
        {data.map((visit) => (
          <li key={`${visit.visited_on}:${visit.church_name}`}>
            {t("visit", {
              church: visit.church_name,
              date: visit.visited_on.split("-").reverse().join("/"),
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}
