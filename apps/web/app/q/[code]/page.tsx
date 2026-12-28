import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicStorageUrl } from "@kairo/core";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { lirePagePublique } from "../../../lib/printed-code";
import { getServerSupabase } from "../../../lib/supabase/server";
import { PiedLegal } from "../../pied-legal";

// Décision 36 · La page du QR IMPRIMÉ (/q/<code>) : l'église (nom, logo, ville), ses cultes et programmes ouverts à
// TOUTE l'église (en cours ou à venir), et deux suites : faire une demande d'inscription (validée par l'accueil), ou se
// connecter. Un code faux, régénéré ou d'une autre communauté : la même page « introuvable » (rien n'est révélé).
// Jamais de nom de fidèle, jamais un programme de tribu ou de département. Jamais indexée.
type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ code }, community] = await Promise.all([params, getCurrentCommunity()]);
  const t = await getTranslations("fidele.codeImprime");
  const page = community ? await lirePagePublique(community.id, code) : null;
  return {
    title: t("titreOnglet", { eglise: page?.name ?? community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

// Les programmes ouverts à toute l'église, « en cours » d'après l'heure de la requête
async function lireProgrammes(
  supabase: NonNullable<Awaited<ReturnType<typeof getServerSupabase>>>,
  communaute: string,
  code: string,
) {
  const { data } = await supabase.rpc("church_public_services", {
    p_community: communaute,
    p_code: code,
  });
  const maintenant = Date.now();
  return (data ?? []).map((p) => ({
    ...p,
    enCours: new Date(p.starts_at).getTime() <= maintenant,
  }));
}

const BOUTON =
  "inline-flex h-button items-center justify-center rounded-button px-4 text-center text-copy font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none";

export default async function CodeImprimePage({ params }: Props) {
  const [{ code }, community] = await Promise.all([params, getCurrentCommunity()]);
  if (community === null) notFound();
  const page = await lirePagePublique(community.id, code);
  if (page === null) notFound();
  const [t, format, personne, supabase] = await Promise.all([
    getTranslations("fidele.codeImprime"),
    getFormatter(),
    getCurrentPerson(),
    getServerSupabase(),
  ]);
  const liste =
    page.agenda && supabase ? await lireProgrammes(supabase, community.id, page.code) : [];
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;
  const quand = (debut: string) =>
    format.dateTime(new Date(debut), {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "numeric",
      minute: "2-digit",
      timeZone: page.timezone,
    });

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-5 py-6 pt-safe pb-safe">
      <div className="mt-6 flex flex-col items-center gap-3 text-center">
        {logo !== null && (
          // Comme la page de connexion : une balise <img> simple (un logo SVG n'est jamais servi en ligne)
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt={t("logo", { eglise: community.name })}
            width={96}
            height={96}
            className="size-24 rounded-3xl bg-brand object-cover"
          />
        )}
        <h1 className="text-display font-extrabold break-words text-foreground">
          {t("titre", { eglise: page.name })}
        </h1>
        {page.city && <p className="text-item text-muted-foreground">{page.city}</p>}
      </div>

      {page.agenda && (
        <section aria-labelledby="programmes" className="flex flex-col gap-2.5">
          <h2 id="programmes" className="text-title font-bold text-foreground">
            {t("programmes")}
          </h2>
          {liste.length === 0 ? (
            <p className="text-item text-muted-foreground">{t("aucunProgramme")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {liste.map((p) => (
                <li
                  key={`${p.starts_at}-${p.title}`}
                  className="flex min-w-0 flex-col gap-0.5 rounded-card border border-card-line bg-card p-4"
                >
                  <span className="text-meta font-semibold text-primary uppercase">
                    {p.enCours ? t("enCours") : t("prochain")}
                  </span>
                  <span className="text-item font-semibold break-words text-foreground">
                    {p.title}
                  </span>
                  <span className="text-small text-muted-foreground">{quand(p.starts_at)}</span>
                  {p.location && (
                    <span className="text-small break-words text-muted-foreground">
                      {p.location}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="flex flex-col gap-2.5">
        {personne !== null ? (
          <Link
            href="/"
            data-touche="principal"
            className={`${BOUTON} bg-primary text-primary-foreground`}
          >
            {t("monEspace")}
          </Link>
        ) : (
          <>
            {/* Une route (GET) pose le cookie de la demande, puis mène au parcours d'inscription */}
            <Link
              href={`/q/${page.code}/demande`}
              prefetch={false}
              data-touche="principal"
              className={`${BOUTON} bg-primary text-primary-foreground`}
            >
              {t("nouveau")}
            </Link>
            <Link
              href="/connexion"
              data-touche="contour"
              className={`${BOUTON} border border-border bg-card text-foreground`}
            >
              {t("connexion")}
            </Link>
            <p className="text-center text-meta text-muted-foreground">{t("validation")}</p>
          </>
        )}
      </div>
      <PiedLegal className="mt-auto flex flex-col gap-1 pb-6" />
    </main>
  );
}
