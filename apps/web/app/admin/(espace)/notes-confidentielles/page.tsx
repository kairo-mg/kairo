import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { sensitiveNotesFilterSchema } from "@kairo/core";
import { Input } from "@kairo/ui/components/input";
import { Button } from "@kairo/ui/components/button";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { PastoralNotes } from "../fideles/pastoral-notes";
export default async function ConfidentialNotesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; fiche?: string }>;
}) {
  const access = await verifierAccesAdmin(),
    db = await getServerSupabase();
  if (!access.ok || !db) notFound();
  const params = await searchParams,
    t = await getTranslations("admin.sensitiveNotes");
  const parsed = sensitiveNotesFilterSchema.safeParse({
    query: params.q,
    membershipId: params.fiche,
  });
  if (!parsed.success) notFound();
  const query = parsed.data.query,
    selectedId = parsed.data.membershipId;
  // Cette projection ne donne ni la fiche complète, ni le texte des notes avant consultation.
  const { data, error } = await db.rpc("sensitive_notes_directory", {
    p_church: access.eglise.id,
    p_query: query,
  });
  if (error) notFound();
  const selected = selectedId
    ? await db.rpc("sensitive_notes_directory", {
        p_church: access.eglise.id,
        p_membership: selectedId,
      })
    : null;
  if (selectedId && !selected?.data?.length) notFound();
  const member = selected?.data?.[0];
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <h1 className="text-display font-medium">{t("title")}</h1>
      <p className="text-item text-muted-foreground">{t("help")}</p>
      <form className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-2 text-small font-semibold">
          {t("search")}
          <Input name="q" maxLength={100} defaultValue={query} />
        </label>
        <Button type="submit">{t("filter")}</Button>
      </form>
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <section
          aria-label={t("directory")}
          className="rounded-card border border-card-line bg-card p-5"
        >
          <p className="text-small text-muted-foreground">{t("limit")}</p>
          <ul className="flex flex-col">
            {(data ?? []).map((person) => (
              <li key={person.membership_id}>
                <Link
                  prefetch={false}
                  className="flex min-h-button items-center break-words font-semibold text-primary underline"
                  href={`/admin/notes-confidentielles?fiche=${person.membership_id}`}
                >
                  {person.first_name} {person.last_name}
                </Link>
              </li>
            ))}
          </ul>
          {!data?.length && <p className="text-item">{t("empty")}</p>}
        </section>
        {member && (
          <div className="flex min-w-0 flex-col gap-3">
            <h2 className="text-title font-semibold">
              {member.first_name} {member.last_name}
            </h2>
            <PastoralNotes
              key={member.membership_id}
              membershipId={member.membership_id}
              canWrite={false}
              timezone={access.eglise.timezone}
            />
          </div>
        )}
      </div>
    </div>
  );
}
