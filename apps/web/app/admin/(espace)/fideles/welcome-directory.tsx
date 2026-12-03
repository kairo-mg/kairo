import { checkinFilterSchema } from "@kairo/core";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Input } from "@kairo/ui/components/input";
import { Button } from "@kairo/ui/components/button";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { assignerTribu } from "./actions";
import { ModifierFiche } from "./fiche-edition";
import { MemberCard } from "./member-card";

export async function WelcomeDirectory({
  church,
  query = "",
  membershipId,
}: {
  church: { id: string; name: string };
  query?: string;
  membershipId?: string;
}) {
  const parsed = checkinFilterSchema.safeParse({ membershipId, query });
  if (!parsed.success) notFound();
  const [db, t, tc] = await Promise.all([
    getServerSupabase(),
    getTranslations("admin.fideles"),
    getTranslations("admin.checkin"),
  ]);
  const result = db
    ? await db.rpc("welcome_directory", {
        p_church: church.id,
        ...(membershipId ? { p_membership: membershipId } : {}),
        p_query: query,
      })
    : null;
  const { data: tribes } =
    membershipId && db
      ? await db
          .from("tribes")
          .select("id,name")
          .eq("church_id", church.id)
          .is("archived_at", null)
          .order("name")
      : { data: [] };
  const people = result?.data ?? [];
  if (membershipId && !result?.error && people.length === 0) notFound();
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-display font-semibold text-foreground">
        {membershipId && people[0] ? `${people[0].first_name} ${people[0].last_name}` : t("titre")}
      </h1>
      {/* Lot H1 · L'accueil corrige le nom et les coordonnées (pas le sexe ni la date de naissance : la base refuse) */}
      {membershipId && people[0] && (
        <ModifierFiche
          eglise={church.id}
          membershipId={membershipId}
          nom={`${people[0].first_name} ${people[0].last_name}`}
        />
      )}
      {!membershipId && (
        <>
          <form className="flex flex-wrap items-end gap-3">
            <label className="flex flex-1 flex-col gap-2 text-small font-semibold">
              {tc("search")}
              <Input name="q" defaultValue={query} maxLength={100} />
            </label>
            <Button type="submit">{tc("searchButton")}</Button>
          </form>
          <div className="flex flex-wrap gap-3">
            <Link
              prefetch={false}
              href="/admin/fideles/ajouter"
              className="inline-flex min-h-button items-center text-primary underline"
            >
              {tc("newcomer")}
            </Link>
            <Link
              prefetch={false}
              href="/admin/fideles/inviter"
              className="inline-flex min-h-button items-center text-primary underline"
            >
              {tc("invitation")}
            </Link>
          </div>
        </>
      )}
      {result?.error && <p role="alert">{tc("unavailable")}</p>}
      {!result?.error && people.length === 0 && (
        <p className="text-item text-muted-foreground">{tc("empty")}</p>
      )}
      {people.map((person) => (
        <section
          key={person.membership_id}
          className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5"
        >
          {!membershipId && (
            <Link
              prefetch={false}
              href={`/admin/fideles/${person.membership_id}`}
              className="inline-flex min-h-button items-center text-item font-semibold text-primary underline"
            >
              {person.first_name} {person.last_name}
            </Link>
          )}
          <dl className="text-item">
            <dt className="text-muted-foreground">{t("courriel")}</dt>
            <dd className="break-all">{person.email ?? t("nonRenseigne")}</dd>
            <dt className="text-muted-foreground">{t("telephone")}</dt>
            <dd>{person.phone ?? t("nonRenseigne")}</dd>
          </dl>
          {membershipId && (
            <FormulaireAdmin
              action={assignerTribu}
              bouton={t("assigner")}
              reinitialiser={false}
              messages={{
                succes: t("succes"),
                formulaire: tc("error"),
                refus: tc("error"),
                deja: tc("error"),
                lie: tc("error"),
                technique: tc("unavailable"),
                enCours: tc("saving"),
              }}
            >
              <input type="hidden" name="membershipId" value={membershipId} />
              <label className="flex flex-col gap-2 text-small font-semibold">
                {tc("assignTribe")}
                <select
                  name="tribu"
                  defaultValue=""
                  required
                  className="h-button rounded-field border border-input bg-background px-3 text-item"
                >
                  <option value="" disabled>
                    {tc("chooseTribe")}
                  </option>
                  {(tribes ?? []).map((tribe) => (
                    <option key={tribe.id} value={tribe.id}>
                      {tribe.name}
                    </option>
                  ))}
                  <option value="aucune">{t("sansTribu")}</option>
                </select>
              </label>
            </FormulaireAdmin>
          )}
          {membershipId && (
            <MemberCard
              membershipId={membershipId}
              name={`${person.first_name} ${person.last_name}`}
              church={church.name}
            />
          )}
        </section>
      ))}
    </div>
  );
}
