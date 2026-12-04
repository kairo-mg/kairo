import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getCurrentPerson } from "../../lib/auth";
import { getCurrentCommunity } from "../../lib/community";
import {
  COOKIE_ENTREE,
  ENTREE_UTILISEE,
  COOKIE_INSCRIPTION,
  readRegistrationEntry,
} from "../../lib/qr";
import { MEMBER_INVITATION_COOKIE, readMemberInvitation } from "../../lib/member-invitations";
import { COOKIE_DEMANDE, lirePagePublique } from "../../lib/printed-code";
import { Parcours } from "./parcours";

// V03-02, V03-03, V03-04 · L'inscription d'un nouveau venu, après le scan du QR de l'entrée (planche « inscription »,
// étapes 2 à 5 ; l'étape 1 est /entree). Sans cookie d'entrée valable pour CETTE communauté : retour à /entree, qui dit
// « Scannez le code affiché à l'entrée » (cahier 6.6). Une personne déjà connectée va à l'accueil.
// Les réponses restent dans le navigateur jusqu'au consentement : rien n'est écrit avant (actions.ts).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.inscription");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

export default async function InscriptionPage() {
  const [community, jar] = await Promise.all([getCurrentCommunity(), cookies()]);
  if (community === null) notFound();
  if ((await getCurrentPerson()) !== null) redirect("/");
  // La marque « utilisée » garde la page ouverte pour la fin du parcours ; une nouvelle inscription exige un nouveau scan
  // (l'action la refuse).
  const valeur = jar.get(COOKIE_ENTREE)?.value;
  const entree = await readRegistrationEntry(
    valeur,
    jar.get(COOKIE_INSCRIPTION)?.value,
    community.id,
  );
  // Décision 36 · Sans scan du QR tournant, le code IMPRIMÉ ouvre le même parcours en mode DEMANDE (l'accueil valide)
  const demande =
    entree === null && valeur !== ENTREE_UTILISEE
      ? await lirePagePublique(community.id, jar.get(COOKIE_DEMANDE)?.value)
      : null;
  if (valeur !== ENTREE_UTILISEE && entree === null && demande === null) redirect("/entree");

  const invitationToken = jar.get(MEMBER_INVITATION_COOKIE)?.value;
  const invitation =
    invitationToken && demande === null
      ? await readMemberInvitation(community.cell, community.id, invitationToken)
      : null;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-safe pb-safe">
      <div className="flex flex-col gap-4.5 py-6">
        <Parcours
          eglise={community.name}
          invitedEmail={invitation?.email}
          serviceEntry={!!entree?.service && !invitation}
          retour={demande ? `/q/${demande.code}` : undefined}
        />
      </div>
    </main>
  );
}
