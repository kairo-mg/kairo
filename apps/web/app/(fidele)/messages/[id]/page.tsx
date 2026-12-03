import { messageIdSchema, messageParagraphs } from "@kairo/core";
import { Icon } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../../../lib/auth";
import { getCurrentCommunity } from "../../../../lib/community";
import { FUSEAU_DE_REPLI, fuseauDuFidele } from "../../../../lib/fidele";
import { getServerSupabase } from "../../../../lib/supabase/server";
import { BoutonEnregistrer } from "../../enregistrer";
import { MarquerLu } from "../marquer-lu";
import { PucePublic } from "../puce-public";

// V06-09 · Un message de l'église, en entier (depuis l'accueil, la liste ou la notification). Il n'y a pas de réponse
// en fil commun (décision 13) : les réponses privées arrivent en 1.2.0 (« Écrire à l'église »).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.messages");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function MessagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const message = messageIdSchema.safeParse(id);
  const community = await getCurrentCommunity();
  if (community === null || !message.success) notFound();
  const person = await getCurrentPerson();
  if (person === null) redirect("/connexion");
  const [t, format, supabase] = await Promise.all([
    getTranslations("fidele.messages"),
    getFormatter(),
    getServerSupabase(),
  ]);
  const { data } = supabase
    ? await supabase.rpc("my_messages", { p_community: community.id, p_message: message.data })
    : { data: [] };
  const m = data?.[0];
  // Un message qui n'est pas destiné à la personne n'existe pas pour elle
  if (m === undefined) notFound();
  // V06-25 · « Enregistrer » ce message (Moi › Enregistrés) ; en même temps, le fuseau de l'église du message (celle de
  // la personne : my_messages ne rend que ses messages), pour la date et l'heure d'envoi
  const [{ data: enregistres }, { timeZone }] = supabase
    ? await Promise.all([
        supabase.rpc("my_saved_items", { p_church: m.church_id }),
        fuseauDuFidele(supabase, m.church_id),
      ])
    : [{ data: [] }, { timeZone: FUSEAU_DE_REPLI }];
  const enregistre = (enregistres ?? []).find((e) => e.message_id === m.id)?.id ?? null;
  const te = await getTranslations("fidele.moi.enregistres");

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <header className="flex items-center gap-2.5 pt-4">
          <Link
            href="/messages"
            aria-label={t("retour")}
            className="flex size-button shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="chevron-left" className="size-5" />
          </Link>
          <span className="text-small text-muted-foreground">{t("titre")}</span>
        </header>
        <article className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-5">
          <PucePublic type={m.target_type} nom={m.target_name} />
          <h1 className="text-display font-extrabold break-words text-foreground">{m.title}</h1>
          <p className="text-small text-muted-foreground">
            {format.dateTime(new Date(m.sent_at), {
              dateStyle: "full",
              timeStyle: "short",
              timeZone,
            })}
          </p>
          <div className="flex flex-col gap-3 text-item text-foreground">
            {messageParagraphs(m.body).map((p, i) => (
              <p key={i} className="break-words whitespace-pre-line">
                {p}
              </p>
            ))}
          </div>
          <BoutonEnregistrer
            churchId={m.church_id}
            cible={{ kind: "message", messageId: m.id }}
            enregistreId={enregistre}
            libelles={{
              enregistrer: te("enregistrer"),
              enregistre: te("enregistre"),
              erreur: te("erreur"),
            }}
          />
        </article>
        {m.read_at === null && <MarquerLu id={m.id} />}
      </main>
    </>
  );
}
