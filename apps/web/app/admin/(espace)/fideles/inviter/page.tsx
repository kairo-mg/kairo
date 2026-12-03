import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Input } from "@kairo/ui/components/input";
import { getActiveChurchAuthority } from "../../../../../lib/auth";
import { getServerSupabase } from "../../../../../lib/supabase/server";
import { FormulaireAdmin } from "../../formulaire-admin";
import { inviteMember, reviewMemberInvitation } from "../invitation-actions";

export default async function InviteMemberPage() {
  const [authority, db, t, tf] = await Promise.all([
    getActiveChurchAuthority(),
    getServerSupabase(),
    getTranslations("admin.memberInvitation"),
    getTranslations("admin.formulaires"),
  ]);
  if (
    !authority ||
    !db ||
    !(authority.isSuperAdmin || authority.roles.some((r) => r === "welcome" || r === "pastor"))
  )
    notFound();
  const { data: invitations } = await db
    .from("member_invitations")
    .select("id,email,used_at,approved_at,membership_id")
    .eq("church_id", authority.eglise.id)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  const messages = {
    succes: t("success"),
    formulaire: tf("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: tf("erreurTechnique"),
    lie: tf("erreurTechnique"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  };
  return (
    <>
      <h1 className="text-display font-medium">{t("title")}</h1>
      <p className="text-item text-muted-foreground">{t("intro")}</p>
      <section className="max-w-xl rounded-card border border-card-line bg-card p-6">
        <FormulaireAdmin action={inviteMember} bouton={t("send")} messages={messages}>
          <label className="flex flex-col gap-1 text-small font-semibold">
            {t("email")}
            <Input name="email" type="email" required autoComplete="email" />
          </label>
          <label className="flex flex-col gap-1 text-small font-semibold">
            {t("validation")}
            <select
              name="requiresApproval"
              className="h-button rounded-field border border-input bg-background px-3"
            >
              <option value="non">{t("noApproval")}</option>
              <option value="oui">{t("approval")}</option>
            </select>
          </label>
        </FormulaireAdmin>
      </section>
      <h2 className="text-title font-semibold">{t("pendingTitle")}</h2>
      {(invitations ?? []).length === 0 && (
        <p className="text-item text-muted-foreground">{t("empty")}</p>
      )}
      <ul className="flex flex-col gap-4">
        {(invitations ?? []).map((i) => (
          <li
            key={i.id}
            className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
          >
            <p className="break-all font-semibold">{i.email}</p>
            {i.membership_id && (
              <Link
                prefetch={false}
                href={`/admin/fideles/${i.membership_id}`}
                className="flex min-h-button items-center text-primary underline"
              >
                {t("reviewFile")}
              </Link>
            )}
            <p className="text-small text-muted-foreground">
              {i.approved_at
                ? t("approved")
                : i.used_at
                  ? t("waitingApproval")
                  : t("waitingSubmission")}
            </p>
            <FormulaireAdmin
              action={reviewMemberInvitation}
              bouton={i.used_at ? t("approve") : t("revoke")}
              messages={messages}
              reinitialiser={false}
            >
              <input type="hidden" name="invitationId" value={i.id} />
              <input type="hidden" name="approve" value={i.used_at ? "oui" : "non"} />
              {i.used_at && <p className="text-small text-muted-foreground">{t("retryHelp")}</p>}
            </FormulaireAdmin>
          </li>
        ))}
      </ul>
    </>
  );
}
