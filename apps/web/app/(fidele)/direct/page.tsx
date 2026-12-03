import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { appartenanceDuFideleConnecte, egliseDuFidele, fuseauDuFidele } from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { BoutonPartager } from "../partager";
import { AvertirDirect } from "./avertir-direct";

// V06-12 · La page Direct (planche « direct ») : le direct reste sur les pages de l'église ; l'application prévient
// (notification à « On est en direct ») et renvoie vers chaque plateforme, un bouton par plateforme.
// V06-13 · « Partager le direct » : le lien PUBLIC de la première plateforme en direct (celui d'une page de l'église,
// que tout le monde peut ouvrir), par le menu de partage du téléphone.
// Lot D2 · Sans direct : la date du prochain culte de toute l'église ; et l'interrupteur « M'avertir au début du culte »
// (la préférence « live » des réglages, V06-18).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.direct");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

// Lot V1b · L'icône d'une page de diffusion, d'après son nom (planche « direct ») ; une autre plateforme : la caméra
function iconeDePlateforme(nom: string): "users" | "camera" | "music" {
  const n = nom.trim().toLowerCase();
  if (n.includes("facebook")) return "users";
  if (n.includes("tiktok")) return "music";
  return "camera";
}

export default async function DirectPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");
  const [t, format, supabase] = await Promise.all([
    getTranslations("fidele.direct"),
    getFormatter(),
    getServerSupabase(),
  ]);
  const eglise = supabase ? await egliseDuFidele(supabase, community.id) : null;
  if (supabase === null || eglise === null) notFound();
  const { data: actif } = await supabase.rpc("has_module", { p_church: eglise, p_key: "live" });
  if (!actif) notFound();
  const [
    { data: plateformes },
    { data: seances },
    { timeZone, nomEglise },
    { data: prochains },
    { data: preferences },
  ] = await Promise.all([
    supabase
      .from("live_platforms")
      .select("id,name,url")
      .eq("church_id", eglise)
      .is("archived_at", null)
      .order("position")
      .order("name"),
    supabase.rpc("current_live_session", { p_church: eglise }),
    // Le fuseau et le nom de SON église : l'heure du début du direct, le texte du partage
    fuseauDuFidele(supabase, eglise),
    // Le prochain culte de toute l'église (la RLS ne rend que ce que la personne peut lire)
    supabase
      .from("services")
      .select("starts_at")
      .eq("church_id", eglise)
      .eq("audience", "church")
      .is("archived_at", null)
      .gt("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(1),
    supabase.rpc("my_notification_preferences", { p_church: eglise }),
  ]);
  const prochain = prochains?.[0]?.starts_at ?? null;
  const avertir = preferences?.[0]?.live ?? null;
  const seance = seances?.[0] ?? null;
  const lienEnDirect = seance
    ? (plateformes ?? []).find((p) => seance.platform_ids.includes(p.id))?.url
    : undefined;

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-safe pb-tabbar">
        <header className="flex items-center gap-2 pt-1">
          <Link
            href="/"
            aria-label={t("retour")}
            className="flex size-button shrink-0 items-center justify-center rounded-full bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="chevron-left" className="size-5.5" />
          </Link>
          <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
        </header>

        {seance !== null ? (
          <section
            aria-labelledby="direct-en-cours"
            className="flex flex-col gap-4 rounded-3xl bg-brand-night p-5.5 text-brand-foreground"
          >
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-destructive px-2.5 py-1 text-meta font-bold text-white uppercase">
              <span aria-hidden="true" className="size-2 rounded-full bg-white" />
              {t("enDirect")}
            </span>
            <h2 id="direct-en-cours" className="text-title font-bold">
              {t("cultEnDirect")}
            </h2>
            <p className="text-small">
              {t("commence", {
                heure: format.dateTime(new Date(seance.started_at), {
                  timeStyle: "short",
                  timeZone,
                }),
              })}
            </p>
            {lienEnDirect && (
              <BoutonPartager
                texte={t("partageTexte", { eglise: nomEglise ?? community.name })}
                url={lienEnDirect}
                libelle={t("partager")}
                avecTexte
                className="h-13 w-full bg-card text-brand-dark"
              />
            )}
          </section>
        ) : (
          <section className="flex flex-col gap-2.5 rounded-card border border-card-line bg-card p-5.5">
            <h2 className="text-title font-bold text-foreground">{t("aucun")}</h2>
            <p className="text-small text-muted-foreground">
              {prochain !== null &&
                `${t("prochain", {
                  date: format.dateTime(new Date(prochain), {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone,
                  }),
                })} `}
              {t("prevenu")}
            </p>
          </section>
        )}

        <section aria-labelledby="regarder-sur" className="flex flex-col gap-2.5">
          <h2 id="regarder-sur" className="text-title font-extrabold text-foreground">
            {t("regarderSur")}
          </h2>
          {(plateformes ?? []).length === 0 ? (
            <p className="text-small text-muted-foreground">{t("aucunePlateforme")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-card border border-card-line bg-card">
              {(plateformes ?? []).map((p) => {
                const allume = seance?.platform_ids.includes(p.id) ?? false;
                return (
                  <li key={p.id}>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t("ouvrir", {
                        nom: p.name,
                        etat: allume ? t("enDirect") : t("pasEnDirect"),
                      })}
                      className="flex min-h-14 items-center gap-3 px-3.5 py-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${allume ? "bg-primary/10 text-brand-dark" : "bg-muted text-muted-foreground"}`}
                      >
                        <Icon name={iconeDePlateforme(p.name)} className="size-4.5" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-item font-semibold text-foreground">
                        {p.name}
                      </span>
                      {allume ? (
                        <span className="flex items-center gap-1.5 text-small font-semibold text-destructive">
                          <span aria-hidden="true" className="size-2 rounded-full bg-destructive" />
                          {t("enDirect")}
                        </span>
                      ) : (
                        <span className="text-small text-muted-foreground">{t("pasEnDirect")}</span>
                      )}
                      <Icon
                        name="external"
                        aria-hidden="true"
                        className="size-4.5 text-foreground"
                      />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {avertir !== null && (
          <AvertirDirect
            churchId={eglise}
            actif={avertir}
            libelles={{
              titre: t("avertir"),
              detail: t("avertirDetail"),
              erreur: t("avertirErreur"),
            }}
          />
        )}
      </main>
    </>
  );
}
