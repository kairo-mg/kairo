import { messageAudienceSchema } from "@kairo/core";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { verifierAccesAdmin } from "../../../../lib/admin/acces";
import { getActiveChurchAuthority } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { reprendreEnvois } from "./actions";
import { CorrectionAnnonce } from "./correction-annonce";
import { FormulaireMessage, type Groupe } from "./formulaire-message";

// V06-06 · « Messages et annonces » (planche « annonces ») : écrire à toute l'église ou à un groupe filtré par statut,
// sexe et âge, avec le nombre de destinataires AVANT l'envoi ; à droite, les messages envoyés et l'état des courriels.
// L'écran ne propose que les publics auxquels la personne peut écrire ; la base le revérifie à chaque calcul et à
// l'envoi (règle 2). Écart voulu avec la planche : pas de « Date affichée » (absente du modèle de données) ; elle
// viendra, si l'église la demande, avec l'affichage sur l'accueil (V06-09).

const CARTE = "flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5";

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("admin.messages"),
  ]);
  return {
    title: `${t("title")} · ${community?.name ?? ""}`,
    robots: { index: false, follow: false },
  };
}

export default async function MessagesPage() {
  const [acces, autorite, supabase] = await Promise.all([
    verifierAccesAdmin(),
    getActiveChurchAuthority(),
    getServerSupabase(),
  ]);
  if (!acces.ok || supabase === null || autorite === null) notFound();
  const eglise = acces.eglise.id;
  const { data: actif } = await supabase.rpc("has_module", {
    p_church: eglise,
    p_key: "announcements",
  });
  const toutLeMonde = autorite.isSuperAdmin || autorite.roles.includes("pastor");
  if (
    !actif ||
    (!toutLeMonde && !autorite.roles.some((r) => r === "tribe_leader" || r === "dept_leader"))
  )
    notFound();

  // Les groupes auxquels la personne peut écrire : tous (pasteur, super admin), sinon ceux de ses rôles
  const { data: appartenance } = await supabase
    .from("memberships")
    .select("id")
    .eq("church_id", eglise)
    .eq("person_id", acces.personne.id)
    .is("archived_at", null)
    .maybeSingle();
  const [{ data: tribus }, { data: departements }, { data: perimetres }, envoyes, t, format, tc] =
    await Promise.all([
      supabase
        .from("tribes")
        .select("id,name")
        .eq("church_id", eglise)
        .is("archived_at", null)
        .order("name"),
      supabase
        .from("departments")
        .select("id,name")
        .eq("church_id", eglise)
        .is("archived_at", null)
        .order("name"),
      appartenance === null
        ? Promise.resolve({ data: [] as { scope_id: string | null }[] })
        : supabase
            .from("member_roles")
            .select("scope_id")
            .eq("membership_id", appartenance.id)
            .in("role", ["tribe_leader", "dept_leader"])
            .is("archived_at", null),
      supabase.rpc("my_sent_messages", { p_church: eglise }),
      getTranslations("admin.messages"),
      getFormatter(),
      getTranslations("admin.messages.correction"),
    ]);
  const miens = new Set((perimetres ?? []).map((p) => p.scope_id));
  const permis = (id: string) => toutLeMonde || miens.has(id);
  const groupes: Groupe[] = [
    ...(toutLeMonde
      ? [
          { valeur: "church", nom: t("groupes.church"), famille: null },
          { valeur: "leaders", nom: t("groupes.leaders"), famille: null },
        ]
      : []),
    ...(tribus ?? [])
      .filter((g) => permis(g.id))
      .map((g) => ({ valeur: `tribe:${g.id}`, nom: g.name, famille: "tribe" as const })),
    ...(departements ?? [])
      .filter((g) => permis(g.id))
      .map((g) => ({ valeur: `department:${g.id}`, nom: g.name, famille: "department" as const })),
  ];
  const noms = new Map(
    [...(tribus ?? []), ...(departements ?? [])].map((g) => [g.id, g.name] as const),
  );
  const nomDuPublic = (brut: unknown) => {
    const audience = messageAudienceSchema.safeParse(brut);
    if (!audience.success) return t("groupes.church");
    const cible = audience.data.cible;
    return cible.type === "church" || cible.type === "leaders"
      ? t(`groupes.${cible.type}`)
      : (noms.get(cible.id) ?? t("groupes.archive"));
  };

  // Les pastilles de la planche (pubChip) : toute l'église en rouge clair, une tribu en doré, un département en vert
  const pastilleDuPublic = (brut: unknown) => {
    const type = messageAudienceSchema.safeParse(brut).data?.cible.type;
    return type === "tribe"
      ? "bg-brand-secondary/15 text-yellow-800"
      : type === "department"
        ? "bg-primary/10 text-brand-dark"
        : "bg-red-50 text-red-700";
  };

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-display font-medium text-foreground">{t("title")}</h1>
          <p className="text-copy text-muted-foreground">{t("intro")}</p>
        </div>
      </div>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-5">
        <section className={`${CARTE} lg:col-span-2`} aria-labelledby="nouveau-message">
          <h2 id="nouveau-message" className="text-title font-semibold text-foreground">
            {t("nouveau")}
          </h2>
          {groupes.length === 0 ? (
            <p className="text-small text-muted-foreground">{t("aucunGroupe")}</p>
          ) : (
            <FormulaireMessage id={crypto.randomUUID()} groupes={groupes} />
          )}
        </section>
        <section className={`${CARTE} lg:col-span-3`} aria-labelledby="messages-envoyes">
          <h2 id="messages-envoyes" className="text-title font-semibold text-foreground">
            {t("envoyes")}
          </h2>
          {envoyes.error !== null || envoyes.data.length === 0 ? (
            <p className="text-small text-muted-foreground">{t("aucunEnvoye")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {envoyes.data.map((m) => (
                <li key={m.id} className="flex min-w-0 flex-col gap-1 py-3">
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
                    <span className="min-w-0 text-item font-semibold break-words text-foreground">
                      {m.title}
                      {m.edited_at !== null && (
                        <span className="ml-2 text-meta font-normal text-muted-foreground">
                          {tc("corrigee")}
                        </span>
                      )}
                    </span>
                    <span
                      className={`rounded-tag px-1.5 py-0.5 text-tag font-medium ${pastilleDuPublic(m.audience)}`}
                    >
                      {nomDuPublic(m.audience)}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-small text-muted-foreground">{m.body}</p>
                  <p className="text-small text-muted-foreground">
                    {t("etat", {
                      date: format.dateTime(new Date(m.sent_at), {
                        dateStyle: "long",
                        timeZone: acces.eglise.timezone,
                      }),
                      total: m.recipients,
                      courriels: m.emails_sent,
                    })}
                  </p>
                  {m.emails_pending > 0 && (
                    <form action={reprendreEnvois} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="messageId" value={m.id} />
                      <span className="text-small text-foreground">
                        {t("enAttente", { count: m.emails_pending })}
                      </span>
                      <button
                        type="submit"
                        className="min-h-11 rounded-button px-2 text-small font-semibold text-primary underline-offset-4 hover:underline"
                      >
                        {t("reprendre")}
                      </button>
                    </form>
                  )}
                  {m.emails_failed > 0 && (
                    <p className="text-small text-destructive">
                      {t("echecs", { count: m.emails_failed })}
                    </p>
                  )}
                  {/* Lot H2 · Corriger ou retirer l'annonce (son auteur ; la base décide) */}
                  <CorrectionAnnonce messageId={m.id} titre={m.title} texte={m.body} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
