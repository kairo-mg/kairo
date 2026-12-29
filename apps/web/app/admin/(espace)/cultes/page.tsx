import { hasModule } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import { Input } from "@kairo/ui/components/input";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActiveChurchAuthority, getAdminContext } from "../../../../lib/auth";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { FormulaireAdmin } from "../formulaire-admin";
import { archiveService, archiveServiceType, saveService, saveServiceType } from "./actions";

const CARD = "flex min-w-0 flex-col gap-4 rounded-card border border-card-line bg-card p-5";
const SELECT =
  "h-button w-full rounded-field border border-input bg-background px-3 text-small text-foreground";

// La lecture dépend de l'heure de la requête et inclut les cultes dont le pointage est encore ouvert.
async function readServices(
  db: NonNullable<Awaited<ReturnType<typeof getServerSupabase>>>,
  churchId: string,
) {
  return db
    .from("services")
    .select("*")
    .eq("church_id", churchId)
    .is("archived_at", null)
    .gte("starts_at", new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString())
    .order("starts_at")
    .limit(200);
}

// Planche « agenda-admin » : formulaire à gauche, occurrences à droite. Aucun rappel fictif avant V06.
// Lot P6b · Les modules viennent du contexte déjà lu par le gabarit (admin_context) : une étape de moins.
export default async function CultesPage() {
  const [authority, contexte, db, t, tf] = await Promise.all([
    getActiveChurchAuthority(),
    getAdminContext(),
    getServerSupabase(),
    getTranslations("admin.services"),
    getTranslations("admin.formulaires"),
  ]);
  if (!authority || !contexte || !db) redirect("/admin/connexion");
  const church = authority.eglise;
  const enabled = contexte.modules;
  if (
    (!hasModule(enabled, "presences") && !hasModule(enabled, "agenda")) ||
    (!authority.isSuperAdmin && !authority.roles.includes("pastor"))
  )
    return <p>{t("reserve")}</p>;
  const [{ data: types }, { data: services }, { data: tribes }, { data: departments }] =
    await Promise.all([
      db
        .from("service_types")
        .select("id,name")
        .eq("church_id", church.id)
        .is("archived_at", null)
        .order("name"),
      readServices(db, church.id),
      db.from("tribes").select("id,name").eq("church_id", church.id).is("archived_at", null),
      db.from("departments").select("id,name").eq("church_id", church.id).is("archived_at", null),
    ]);
  const messages = {
    succes: t("succes"),
    formulaire: tf("erreurFormulaire"),
    refus: tf("erreurRefus"),
    deja: tf("erreurDeja"),
    lie: t("typeInUse"),
    technique: tf("erreurTechnique"),
    enCours: tf("enCours"),
  };
  const groups = [...(tribes ?? []), ...(departments ?? [])];
  const format = await getFormatter();
  const fields = (service?: NonNullable<typeof services>[number]) => (
    <>
      <label className="flex flex-col gap-1.5 text-meta font-medium [&_input]:text-small [&_input]:font-normal [&_select]:text-small [&_select]:font-normal">
        {t("title")}
        <Input name="title" defaultValue={service?.title} required maxLength={160} />
      </label>
      <label className="flex flex-col gap-1.5 text-meta font-medium [&_input]:text-small [&_input]:font-normal [&_select]:text-small [&_select]:font-normal">
        {t("type")}
        <select className={SELECT} name="typeId" defaultValue={service?.service_type_id} required>
          {(types ?? []).map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-3">
        <label className="flex flex-col gap-1.5 text-meta font-medium [&_input]:text-small [&_input]:font-normal [&_select]:text-small [&_select]:font-normal">
          {t("date")}
          <Input
            type="datetime-local"
            name="localStart"
            defaultValue={
              service
                ? new Intl.DateTimeFormat("sv-SE", {
                    timeZone: church.timezone,
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    hourCycle: "h23",
                  })
                    .format(new Date(service.starts_at))
                    .replace(" ", "T")
                : undefined
            }
            required
          />
        </label>
        <label className="flex flex-col gap-1.5 text-meta font-medium [&_input]:text-small [&_input]:font-normal [&_select]:text-small [&_select]:font-normal">
          {t("duration")}
          <Input
            type="number"
            name="duration"
            min={1}
            max={1440}
            defaultValue={
              service
                ? Math.round((Date.parse(service.ends_at) - Date.parse(service.starts_at)) / 60000)
                : 90
            }
            required
          />
        </label>
      </div>
      <p className="text-small text-muted-foreground">{t("timezone", { zone: church.timezone })}</p>
      <label className="flex flex-col gap-1.5 text-meta font-medium [&_input]:text-small [&_input]:font-normal [&_select]:text-small [&_select]:font-normal">
        {t("location")}
        <Input name="location" defaultValue={service?.location} maxLength={200} />
      </label>
      <label className="flex flex-col gap-1.5 text-meta font-medium [&_input]:text-small [&_input]:font-normal [&_select]:text-small [&_select]:font-normal">
        {t("audience")}
        <select
          className={SELECT}
          name="audienceChoice"
          defaultValue={
            service?.audience_id ? `${service.audience}:${service.audience_id}` : "church"
          }
        >
          <option value="church">{t("church")}</option>
          <optgroup label={t("tribe")}>
            {(tribes ?? []).map((group) => (
              <option key={group.id} value={`tribe:${group.id}`}>
                {group.name}
              </option>
            ))}
          </optgroup>
          <optgroup label={t("department")}>
            {(departments ?? []).map((group) => (
              <option key={group.id} value={`department:${group.id}`}>
                {group.name}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      {service ? (
        <>
          <input type="hidden" name="recurrence" value="none" />
          <input type="hidden" name="id" value={service.id} />
          <p className="text-small text-muted-foreground">{t("oneOccurrence")}</p>
        </>
      ) : (
        <label className="flex flex-col gap-1.5 text-meta font-medium [&_input]:text-small [&_input]:font-normal [&_select]:text-small [&_select]:font-normal">
          {t("repeat")}
          <select className={SELECT} name="recurrence">
            {(["none", "weekly", "monthly"] as const).map((value) => (
              <option key={value} value={value}>
                {t(value)}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-display font-medium text-foreground">{t("heading")}</h1>
        <p className="text-copy text-muted-foreground">{t("intro")}</p>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-3">
        <section className={CARD}>
          <h2 className="text-title font-semibold">{t("new")}</h2>
          {types?.length ? (
            <FormulaireAdmin
              action={saveService}
              bouton={t("publish")}
              icone="plus"
              pleineLargeur
              messages={messages}
            >
              {fields()}
            </FormulaireAdmin>
          ) : (
            <p>{t("needType")}</p>
          )}
        </section>
        <section className={`${CARD} xl:col-span-2`}>
          <h2 className="text-title font-semibold">{t("upcoming")}</h2>
          {!services?.length && <p className="text-small text-muted-foreground">{t("empty")}</p>}
          <ul className="divide-y divide-border">
            {(services ?? []).map((service) => (
              <li key={service.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 py-3">
                {/* La planche : date, programme, qui le voit et lieu, puis les actions, alignés d'une ligne à l'autre.
                    Un panneau ouvert (Modifier, Archiver) passe dessous, sur toute la largeur. */}
                <p className="w-32 shrink-0 text-small text-foreground">
                  {format.dateTime(new Date(service.starts_at), {
                    timeZone: church.timezone,
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>
                <div className="flex min-w-40 flex-1 flex-col gap-1">
                  <h3 className="text-item font-semibold">{service.title}</h3>
                  <p className="flex flex-wrap items-center gap-2 text-small text-muted-foreground">
                    <span
                      className={
                        service.audience_id === null
                          ? undefined
                          : "rounded-tag bg-primary/10 px-2.5 py-0.5 text-tag font-medium text-brand-dark"
                      }
                    >
                      {groups.find((g) => g.id === service.audience_id)?.name ?? t("church")}
                    </span>
                    {service.location && <span>{service.location}</span>}
                  </p>
                </div>
                <div className="contents">
                  {hasModule(enabled, "presences") && (
                    <Link
                      prefetch={false}
                      aria-label={t("qr")}
                      title={t("shortQr")}
                      data-touche="contour"
                      className="inline-flex size-button items-center justify-center rounded-button border border-border text-primary"
                      href={`/admin/qr?culte=${service.id}`}
                    >
                      <Icon name="qr" className="size-5" />
                    </Link>
                  )}
                  <details className="open:order-last open:w-full">
                    <summary
                      data-touche="contour"
                      className="flex min-h-button w-fit cursor-pointer list-none items-center rounded-button border border-border px-3 text-small font-semibold"
                    >
                      {t("edit")}
                    </summary>
                    <div className="mt-3">
                      <FormulaireAdmin
                        action={saveService}
                        bouton={t("save")}
                        messages={messages}
                        reinitialiser={false}
                      >
                        {fields(service)}
                      </FormulaireAdmin>
                    </div>
                  </details>
                  <details className="open:order-last open:w-full">
                    <summary
                      data-touche="danger"
                      className="flex min-h-button w-fit cursor-pointer list-none items-center gap-1.5 rounded-button px-3 text-small font-semibold text-destructive"
                    >
                      {t("archive")}
                    </summary>
                    <FormulaireAdmin
                      action={archiveService}
                      bouton={t("confirmArchive")}
                      messages={messages}
                      variant="destructive"
                    >
                      <input type="hidden" name="id" value={service.id} />
                      <p className="text-small">{t("archiveHelp")}</p>
                      {service.recurrence_rule && (
                        <label className="flex min-h-11 items-center gap-2 text-small">
                          <input type="checkbox" name="series" />
                          {t("stopSeries")}
                        </label>
                      )}
                    </FormulaireAdmin>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className={CARD}>
        <h2 className="text-title font-semibold">{t("types")}</h2>
        <FormulaireAdmin action={saveServiceType} bouton={t("addType")} messages={messages} enLigne>
          <label className="flex flex-col gap-1.5 text-meta font-medium [&_input]:text-small [&_input]:font-normal [&_select]:text-small [&_select]:font-normal">
            {t("typeName")}
            <Input name="name" maxLength={80} required />
          </label>
        </FormulaireAdmin>
        <ul className="divide-y divide-border">
          {(types ?? []).map((type) => (
            <li key={type.id} className="flex flex-wrap items-end gap-3 py-3">
              <FormulaireAdmin
                action={saveServiceType}
                bouton={t("save")}
                messages={messages}
                enLigne
                reinitialiser={false}
              >
                <input type="hidden" name="id" value={type.id} />
                <label className="flex flex-col gap-1.5 text-meta font-medium [&_input]:text-small [&_input]:font-normal [&_select]:text-small [&_select]:font-normal">
                  {t("typeName")}
                  <Input name="name" defaultValue={type.name} maxLength={80} required />
                </label>
              </FormulaireAdmin>
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center px-3 text-small text-destructive">
                  {t("archive")}
                </summary>
                <FormulaireAdmin
                  action={archiveServiceType}
                  bouton={t("confirmArchive")}
                  messages={messages}
                  variant="destructive"
                >
                  <input type="hidden" name="id" value={type.id} />
                  <p>{t("archiveTypeHelp")}</p>
                </FormulaireAdmin>
              </details>
            </li>
          ))}
        </ul>
      </section>
      {/* Lot H2 · Les cultes et types archivés se restaurent sur leur propre page (archives/) */}
      <Link
        prefetch={false}
        href="/admin/cultes/archives"
        className="inline-flex min-h-button items-center self-start text-small font-semibold text-primary underline"
      >
        {t("archives.lien")}
      </Link>
    </>
  );
}
