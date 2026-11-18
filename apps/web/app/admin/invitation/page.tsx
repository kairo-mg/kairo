import { hashInvitationToken, invitationTokenSchema } from "@kairo/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getCurrentCommunity } from "../../../lib/community";
import { getServerSupabase } from "../../../lib/supabase/server";
import { FormulaireActivation } from "./formulaire-activation";

// V02-10 · Activation d'un compte invité : /admin/invitation?jeton=… (le lien du courriel de V02-09).
// Le jeton est vérifié dès l'affichage (invitation en attente, de CETTE communauté) ; sinon, un message clair.
// Rien de l'invitation n'est montré sans un jeton valable. Mise en page : la carte de la connexion de l'administration.
const CLE_DU_ROLE = { welcome: "welcome", media: "media", super_admin: "superAdmin" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.activation");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
    // Le lien contient un jeton : il ne doit jamais partir vers un autre site par l'en-tête Referer
    referrer: "no-referrer",
  };
}

export default async function ActivationPage({
  searchParams,
}: {
  searchParams: Promise<{ jeton?: string | string[] }>;
}) {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const t = await getTranslations("admin.activation");
  const tRoles = await getTranslations("admin.invitations.roles");

  const { jeton } = await searchParams;
  const lu = invitationTokenSchema.safeParse(jeton);
  const supabase = await getServerSupabase();
  const { data } =
    lu.success && supabase
      ? await supabase.rpc("invitation_by_token", {
          p_token_hash: await hashInvitationToken(lu.data),
        })
      : { data: null };
  const invitation = Array.isArray(data) ? data[0] : undefined;
  const valable =
    lu.success && invitation !== undefined && invitation.community_id === community.id;

  // Le formulaire est TOUJOURS rendu, au même endroit : quand une étape modifie les cookies (connexion, double
  // authentification), Next.js recharge cette page côté serveur. L'invitation est alors « utilisée » ; si la page
  // remplaçait le formulaire par un message, son état serait perdu, et avec lui les codes de secours (bogue trouvé par
  // le test de parcours, 18 novembre 2026). C'est le formulaire qui affiche « lien non valable », et seulement avant
  // que l'activation ait commencé.
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-muted/40 px-5 py-10">
      <div className="flex w-full max-w-105 flex-col gap-4.5 rounded-card bg-card p-7 shadow-sm">
        <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
        <FormulaireActivation
          jeton={lu.success ? lu.data : ""}
          valable={valable}
          bonjour={
            valable && invitation
              ? t("bonjour", {
                  prenom: invitation.first_name,
                  eglise: community.name,
                  role:
                    invitation.role in CLE_DU_ROLE
                      ? tRoles(CLE_DU_ROLE[invitation.role as keyof typeof CLE_DU_ROLE])
                      : invitation.role,
                })
              : null
          }
        />
      </div>
    </main>
  );
}
