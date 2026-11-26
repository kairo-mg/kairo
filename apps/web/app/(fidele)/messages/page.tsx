import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import {
  appartenanceDuFideleConnecte,
  FUSEAU_DE_REPLI,
  fuseauDeLEgliseDuFidele,
} from "../../../lib/fidele";
import { getServerSupabase } from "../../../lib/supabase/server";
import { PucePublic } from "./puce-public";

// V06-09 · « Messages et annonces » côté fidèle : les messages de l'église reçus par la personne (jamais ceux d'un
// autre groupe : my_messages ne lit que SA liste de destinataires), du plus récent au plus ancien, nouveaux marqués.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.messages");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function MessagesPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  // Lot P2 · La personne et son église EN MÊME TEMPS (my_home_church) : un aller-retour de moins
  const [person] = await Promise.all([
    getCurrentPerson(),
    appartenanceDuFideleConnecte(community.id),
  ]);
  if (person === null) redirect("/connexion");
  const [t, format, supabase] = await Promise.all([
    getTranslations("fidele.messages"),
    getFormatter(),
    getServerSupabase(),
  ]);
  // Les messages et le fuseau de SON église (pour la date) en même temps
  const [{ data }, { timeZone }] = supabase
    ? await Promise.all([
        supabase.rpc("my_messages", { p_community: community.id }),
        fuseauDeLEgliseDuFidele(supabase, community.id),
      ])
    : [{ data: [] }, { timeZone: FUSEAU_DE_REPLI }];
  const messages = data ?? [];

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <h1 className="pt-4 text-display font-extrabold text-foreground">{t("titre")}</h1>
        {messages.length === 0 ? (
          <p className="text-item text-muted-foreground">{t("vide")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-card border border-border bg-card">
            {messages.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/messages/${m.id}`}
                  className="flex min-h-button flex-col gap-1.5 px-4 py-3.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <PucePublic type={m.target_type} nom={m.target_name} />
                    {m.read_at === null && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-meta font-semibold text-primary-foreground">
                        {t("nouveau")}
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-item text-foreground ${m.read_at === null ? "font-bold" : "font-semibold"}`}
                  >
                    {m.title}
                  </span>
                  <span className="text-small text-muted-foreground">
                    {format.dateTime(new Date(m.sent_at), { dateStyle: "full", timeZone })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
