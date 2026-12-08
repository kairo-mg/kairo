import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentPerson } from "../../lib/auth";
import { getServerSupabase } from "../../lib/supabase/server";
import { getCurrentCommunity } from "../../lib/community";
import { NoticeManager } from "./notice-manager";
export default async function AbsencesPage() {
  const person = await getCurrentPerson();
  if (!person) redirect("/connexion");
  const db = await getServerSupabase(),
    t = await getTranslations("fidele.absences");
  if (!db) notFound();
  const community = await getCurrentCommunity();
  if (!community) notFound();
  const [{ data: churches, error }, { data: notices, error: noticeError }] = await Promise.all([
    db.rpc("my_absence_churches", { p_community: community.id }),
    db
      .from("absence_notices")
      .select("id,church_id,starts_on,ends_on,kind")
      .eq("person_id", person.id)
      .is("archived_at", null)
      .order("starts_on", { ascending: false }),
  ]);
  if (error || noticeError || !churches?.length) notFound();
  const names = new Map(churches.map((church) => [church.church_id, church.name]));
  const choices = churches.map((c) => ({ membershipId: c.membership_id, name: c.name }));
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-5 pt-safe pb-safe">
      <div className="flex flex-col gap-3 py-8">
        <Link
          href="/"
          className="flex min-h-button items-center font-semibold text-primary underline"
        >
          {t("back")}
        </Link>
        <h1 className="text-display font-extrabold">{t("title")}</h1>
        <p className="text-item text-muted-foreground">{t("help")}</p>
      </div>
      <NoticeManager
        churches={choices}
        notices={(notices ?? []).map((n) => ({ ...n, churchName: names.get(n.church_id) ?? "" }))}
      />
    </main>
  );
}
