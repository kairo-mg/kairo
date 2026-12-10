import { OfflinePrivacy } from "./offline-privacy";
import { getPublicStorageUrl, offlineScopeKey } from "@kairo/core";
import {
  AdminShell,
  AdminTopBar,
  RailFooter,
  RailLabel,
  RailSection,
  railItemVariants,
} from "@kairo/ui/components/admin-shell";
import { Icon } from "@kairo/ui/components/icon";
import { RailMobileButton } from "@kairo/ui/components/rail-mobile";
import { RailPinButton } from "@kairo/ui/components/rail-pin-button";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { RAIL_COOKIE, RAIL_COOKIE_PATH, adminMenu, initials } from "../../../lib/admin/menu";
import { aFaireDeLaSemaine } from "../../../lib/admin/a-faire";
import { notificationsAdmin } from "../../../lib/admin/notifications";
import { verifierAccesAdmin } from "../../../lib/admin/acces";
import { getAdminContext, getVisiteAFaire } from "../../../lib/auth";
import { getCurrentCommunity } from "../../../lib/community";
import { getServerSupabase } from "../../../lib/supabase/server";
import { Cloche } from "./cloche";
import { FilAriane } from "./fil-ariane";
import { MenuAdministration } from "./menu-administration";
import { MenuCompte } from "./menu-compte";
import { BandeauFormation } from "./bandeau-formation";
import { SelecteurEglise } from "./selecteur-eglise";
import { SurveillanceInactivite } from "./surveillance-inactivite";
import { Visite } from "../../visite";

// V02-11 · Le garde de TOUTE l'administration (sauf /admin/connexion et /admin/invitation, hors de ce groupe) :
//   - une session avec un rôle d'administration dans cette communauté ;
//   - ET la double authentification vérifiée (aal2). Une session aal1 (mot de passe seulement) est renvoyée à
//     /admin/connexion, qui demande le code.
// Ce garde protège l'ÉCRAN ; la base protège les DONNÉES (has_role exige aal2) : un appel direct à l'API avec un mot de
// passe volé ne lit rien non plus.
//
// V02-12 · Puis le gabarit (planche v1.6) : barre du haut (logo, communauté, église active et son sélecteur, V02-13,
// initiales), menu à gauche selon l'église active, « garder le menu ouvert » mémorisé, déconnexion.
export default async function EspaceAdministrationLayout({ children }: { children: ReactNode }) {
  // La MÊME vérification que la page de connexion (lib/admin/acces.ts) : jamais de boucle entre les deux
  const acces = await verifierAccesAdmin();
  if (!acces.ok) redirect("/admin/connexion");
  const { eglise, personne } = acces;

  // Lot P6 : les églises, les rôles, le pasteur principal, les modules et l'accès aux notes confidentielles viennent du
  // MÊME appel que la vérification d'accès (admin_context, déjà lu : cache de la requête)
  const [community, jar, contexte, t, tr, supabase, visite] = await Promise.all([
    getCurrentCommunity(),
    cookies(),
    getAdminContext(),
    getTranslations("admin.gabarit"),
    getTranslations("admin.roles.nomsRoles"),
    getServerSupabase(),
    // Visite guidée · Encore à montrer à ce compte ? Lu dans le jeton déjà vérifié.
    getVisiteAFaire("admin"),
  ]);
  if (community === null || contexte === null) notFound();
  const roles = contexte.roles;
  const modulesActifs = contexte.modules;
  // V07-10 « À faire cette semaine » seulement pour le pasteur et le super admin, module Présences actif (la base le
  // revérifie et refuse sinon : pas de compteur). Lu une fois par requête : le tableau de bord reprend cette lecture.
  const pasteurOuAdmin = eglise.isSuperAdmin || roles.includes("pastor");
  // Lot G1 · Lus en même temps : « À faire » et les notifications de la cloche
  const [aFaire, notifications] = await Promise.all([
    pasteurOuAdmin && modulesActifs.includes("presences")
      ? aFaireDeLaSemaine(eglise.id)
      : Promise.resolve(null),
    notificationsAdmin(eglise.id),
  ]);
  const aFaireTotal = aFaire?.total ?? 0;
  // Lot G1 · La cloche pour les rôles qui peuvent recevoir des notifications (alertes, demandes, inscriptions,
  // propositions) : pour le média ou le trésorier, elle serait toujours vide (et s'intercalerait dans l'ordre du clavier)
  const recoitDesNotifications =
    eglise.isSuperAdmin ||
    roles.some((r) => ["pastor", "welcome", "tribe_leader", "dept_leader"].includes(r)) ||
    (notifications?.items.length ?? 0) > 0;
  // Lot G1 · Les lignes de « À faire » qui ont quelque chose à faire
  const lignesAFaire =
    aFaire === null
      ? null
      : (
          [
            { cle: "appeler", n: aFaire.to_call, href: "/admin/suivi" },
            { cle: "accueillir", n: aFaire.to_welcome, href: "/admin/fideles" },
            { cle: "invitations", n: aFaire.expired_invitations, href: "/admin/invitations" },
          ] as const
        )
          .filter((l) => l.n !== null && l.n > 0)
          .map((l) => ({ cle: l.cle, n: l.n ?? 0, href: l.href }));
  // Règle 9 : l'adresse d'un fichier du stockage se construit par packages/core. Le logo n'est jamais en dur.
  const logo = community.logoPath ? getPublicStorageUrl("branding", community.logoPath) : null;
  const ouvert = jar.get(RAIL_COOKIE)?.value === "1";
  const nom = `${personne.firstName} ${personne.lastName}`.trim();
  // Lot G2 · Le menu du compte : le courriel (jeton vérifié, lu sur place) et les rôles dans l'église active
  const jeton = supabase === null ? null : await supabase.auth.getClaims();
  const courriel = typeof jeton?.data?.claims.email === "string" ? jeton.data.claims.email : "";
  const NOMS_ROLES = {
    pastor: "pastor",
    treasurer: "treasurer",
    media: "media",
    welcome: "welcome",
    tribe_leader: "tribeLeader",
    dept_leader: "deptLeader",
  } as const;
  const rolesAffiches = [
    ...(eglise.isSuperAdmin ? [tr("superAdmin")] : []),
    ...roles.flatMap((r) =>
      r in NOMS_ROLES ? [tr(NOMS_ROLES[r as keyof typeof NOMS_ROLES])] : [],
    ),
  ]
    .filter((r, i, liste) => liste.indexOf(r) === i)
    .join(", ");

  return (
    <AdminShell
      navLabel={t("menu")}
      skipLabel={t("allerAuContenu")}
      closeMenuLabel={t("fermerMenu")}
      railOpen={ouvert}
      topBar={
        <AdminTopBar
          menuButton={<RailMobileButton label={t("ouvrirMenu")} />}
          logo={
            logo !== null && (
              // Une balise <img> simple : un logo SVG ne doit jamais être servi en ligne dans la page (fiche V01-10)
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt=""
                width={26}
                height={26}
                className="size-6.5 rounded-md bg-brand object-cover"
              />
            )
          }
          organization={community.name}
          context={<SelecteurEglise eglises={contexte.churches} active={eglise} />}
          actions={
            <>
              {/* Lot G1 · La cloche ouvre le panneau des notifications (Activité, À faire), pour les rôles qui peuvent
                  en recevoir. Lot D3 : le point signale ce qui attend. */}
              {recoitDesNotifications && (
                <Cloche notifications={notifications} aFaire={lignesAFaire} />
              )}
              {/* Lot G2 · Le rond aux initiales ouvre le menu du compte */}
              <MenuCompte
                initiales={initials(personne.firstName, personne.lastName)}
                nom={nom}
                courriel={courriel}
                roles={rolesAffiches}
              />
            </>
          }
        />
      }
      rail={
        <>
          {adminMenu({
            isSuperAdmin: eglise.isSuperAdmin,
            isPrincipalPastor: contexte.isPrincipalPastor,
            roles,
            hasSensitiveNotes: contexte.hasSensitiveNotes,
            modules: modulesActifs,
            aFaire: aFaireTotal,
          }).map((groupe) => (
            <div key={groupe.title ?? "principal"} className="flex flex-col gap-1">
              {groupe.title !== undefined && <RailSection title={t(groupe.title)} />}
              <MenuAdministration
                items={groupe.items.map((element) => ({
                  ...element,
                  label: t(element.label),
                  compteur:
                    element.count === undefined
                      ? undefined
                      : {
                          n: element.count,
                          libelle: t("aFaireCompteur", { count: element.count }),
                        },
                }))}
              />
            </div>
          ))}
          <RailFooter person={nom}>
            {/* V02-16 : ses appareils connectés, et la déconnexion à distance */}
            <MenuAdministration
              items={[
                // V08-02 : un retour pendant la bêta, pour chaque responsable
                { href: "/admin/avis", label: t("avis"), icon: "chat" },
                { href: "/admin/appareils", label: t("appareils"), icon: "device" },
              ]}
            />
            <RailPinButton
              initialOpen={ouvert}
              openLabel={t("garderOuvert")}
              closeLabel={t("replier")}
              cookieName={RAIL_COOKIE}
              cookiePath={RAIL_COOKIE_PATH}
            />
            <form action="/auth/deconnexion" method="post">
              <input type="hidden" name="espace" value="admin" />
              <button type="submit" className={railItemVariants({ active: false })}>
                <Icon name="sign-out" />
                <RailLabel>{t("deconnexion")}</RailLabel>
              </button>
            </form>
          </RailFooter>
        </>
      }
    >
      <OfflinePrivacy
        scope={offlineScopeKey({
          communityId: community.id,
          userId: acces.utilisateur.userId,
          churchId: eglise.id,
        })}
        sessionId={acces.utilisateur.sessionId}
        enabled={
          (eglise.isSuperAdmin || roles.some((role) => role === "pastor" || role === "welcome")) &&
          modulesActifs.includes("presences")
        }
      />
      {/* V07-12 · Le bandeau permanent du mode formation */}
      {eglise.isTraining && (
        <BandeauFormation egliseReelle={contexte.churches.find((e) => !e.isTraining)?.id ?? null} />
      )}
      {/* Lot R4 · Le fil d'Ariane (ordinateur, tablette) ou la flèche vers l'écran parent (téléphone) */}
      <FilAriane />
      {children}
      {/* Visite guidée · Dans la mise en page (elle reste montée quand ?visite=1 change), montrée sur /admin seulement */}
      <Suspense fallback={null}>
        <Visite espace="admin" aFaire={visite} />
      </Suspense>
      {/* V02-16 : avertissement à 25 minutes sans activité, déconnexion à 30 */}
      <SurveillanceInactivite />
    </AdminShell>
  );
}
