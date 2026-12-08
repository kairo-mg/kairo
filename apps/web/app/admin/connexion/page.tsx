import { getPublicStorageUrl } from "@kairo/core";
import type { Metadata } from "next";
import { PiedLegal } from "../../pied-legal";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { estRefusInattendu, verifierAccesAdmin } from "../../../lib/admin/acces";
import { etapeDeLaDoubleAuthentification } from "../../../lib/auth";
import { getServerSupabase } from "../../../lib/supabase/server";
import type { EtatConnexionAdmin } from "./actions";
import { getCurrentCommunity } from "../../../lib/community";
import { FormulaireConnexionAdmin } from "./formulaire-connexion-admin";

// V02-08 · Connexion de l'administration, DISTINCTE de celle des fidèles (cahier 6.6).
// Planche v1.6, écran « login-admin » (authShell) : à gauche une carte (420 px au plus, 28 px de marge intérieure,
// 18 px entre les blocs), à droite le panneau de l'église sur sa couleur foncée. Écarts voulus avec la planche :
//   - pas de verset : un contenu propre à une église, et la page ne montre rien au-delà du nom et du logo (décision 19) ;
//   - « Étape 1 sur 2 », « Étape 2 sur 2 » (V02-11) ; l'étape 3 de la planche (choix de l'église) viendra avec V02-13 ;
//   - pas de « lien de connexion à la place » : l'administration se connecte par mot de passe (puis code TOTP).
// Une personne déjà connectée avec un rôle d'administration est renvoyée à /admin.

export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("admin.connexion");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

// V02-16 · « raison=inactivite » : la personne vient d'être déconnectée après 30 minutes sans activité. Liste fermée :
// une autre valeur n'affiche rien (jamais un texte venu de l'adresse).
type Props = { searchParams: Promise<{ raison?: string | string[] }> };

export default async function ConnexionAdminPage({ searchParams }: Props) {
  const raison = (await searchParams).raison;
  const inactivite = raison === "inactivite";
  // Lot E3 : l'administration s'est verrouillée après 30 minutes sans activité ; le code seulement la rouvre
  const verrou = raison === "verrou";
  const community = await getCurrentCommunity();
  if (community === null) notFound();

  // L'état de départ du formulaire. JAMAIS de redirection d'ici : après la configuration d'un TOTP, la session passe en
  // aal2 et Next.js recharge cette page ; une redirection ferait perdre les nouveaux codes de secours (leçon de V02-10).
  // Le formulaire garde son état au rechargement ; « connecte » ne sert qu'à une visite neuve (il va alors à /admin).
  // La MÊME vérification que le gabarit de /admin (lib/admin/acces.ts) : « connecte » seulement si /admin s'ouvrira
  const acces = await verifierAccesAdmin();
  let etatInitial: EtatConnexionAdmin = { etape: "formulaire" };
  if (acces.ok) etatInitial = { etape: "connecte" };
  // Lot E3 · Un appareil déjà connecté (aal1 : espace fidèle ; « code » : administration verrouillée ou code de plus de
  // 12 heures) : le code de l'application d'authentification seulement, jamais le mot de passe
  else if (acces.raison === "aal1" || acces.raison === "code") {
    const supabase = await getServerSupabase();
    const etape = supabase === null ? null : await etapeDeLaDoubleAuthentification(supabase);
    if (etape !== null) etatInitial = { etape };
  } else if (estRefusInattendu(acces.raison)) {
    etatInitial = { etape: "formulaire", erreur: "technique" };
  }

  const t = await getTranslations("admin.connexion");
  // Règle 9 : l'adresse d'un fichier du stockage se construit par packages/core
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;

  const entete = (
    <>
      <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
      {verrou && (
        <p
          role="status"
          className="rounded-field bg-surface-muted/40 p-3 text-small text-foreground"
        >
          {t("verrou")}
        </p>
      )}
      {inactivite && (
        <p
          role="status"
          className="rounded-field bg-surface-muted/40 p-3 text-small text-foreground"
        >
          {t("inactivite")}
        </p>
      )}
    </>
  );

  return (
    <main className="flex min-h-dvh flex-col md:flex-row">
      <div className="flex grow basis-95 flex-col items-center justify-center gap-4 bg-background px-5 py-10">
        <div className="flex w-full max-w-105 min-w-0 flex-col gap-4.5 rounded-card border border-card-line bg-card p-7">
          <FormulaireConnexionAdmin
            eglise={community.name}
            etatInitial={etatInitial}
            entete={entete}
          />
          <p className="text-meta text-muted-foreground">{t("pasDeCompte")}</p>
        </div>
        <PiedLegal className="flex flex-col gap-1" />
      </div>
      <div className="flex grow basis-80 flex-col justify-center gap-4 bg-brand-night px-10 py-12 text-brand-foreground">
        {logo !== null && (
          // Une balise <img> simple : un logo SVG ne doit jamais être servi en ligne dans la page (fiche V01-10)
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt={t("logo", { eglise: community.name })}
            width={72}
            height={72}
            className="size-18 rounded-2xl bg-brand object-cover"
          />
        )}
        <p className="text-page font-extrabold">
          {community.name}
          <br />
          {t("marque")}
        </p>
        <p className="text-small text-on-dark">{t("reserve")}</p>
      </div>
    </main>
  );
}
