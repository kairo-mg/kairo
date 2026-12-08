import { Icon, type IconName } from "@kairo/ui/components/icon";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentPerson } from "../../lib/auth";
import { getCurrentCommunity } from "../../lib/community";
import { BarreFidele } from "../(fidele)/barre-fidele";
import { BoutonInstaller } from "./bouton-installer";

// V06-19 · « Installer l'application » (cahier 4.17, planche « reglages » → Aide) : un guide en images pour iPhone (Safari :
// Partager, puis « Sur l'écran d'accueil ») et pour Android (Chrome : le menu, puis « Installer l'application »). Sur
// iPhone, c'est indispensable pour recevoir les notifications (iOS 16.4 et plus). Chaque étape montre le bouton à toucher,
// dessiné comme sur le téléphone. Ouverte à tous, même sans compte : on peut installer avant de se connecter.
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  const t = await getTranslations("fidele.installer");
  return {
    title: t("titreOnglet", { eglise: community?.name ?? "" }),
    robots: { index: false, follow: false },
  };
}

type Etape = { texte: string; bouton: string; icone: IconName };

export default async function InstallerPage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const [t, person] = await Promise.all([getTranslations("fidele.installer"), getCurrentPerson()]);
  const valeurs = { eglise: community.name };
  const iphone: Etape[] = [
    { texte: t("iphone.safari"), bouton: t("iphone.safariBouton"), icone: "external" },
    { texte: t("iphone.partager"), bouton: t("iphone.partagerBouton"), icone: "share" },
    {
      texte: t("iphone.ecranAccueil"),
      bouton: t("iphone.ecranAccueilBouton"),
      icone: "square-plus",
    },
    { texte: t("iphone.ouvrir", valeurs), bouton: t("iphone.ouvrirBouton"), icone: "bell" },
  ];
  const android: Etape[] = [
    { texte: t("android.chrome"), bouton: t("android.chromeBouton"), icone: "external" },
    { texte: t("android.menu"), bouton: t("android.menuBouton"), icone: "dots-vertical" },
    { texte: t("android.installer"), bouton: t("android.installerBouton"), icone: "download" },
    { texte: t("android.ouvrir", valeurs), bouton: t("android.ouvrirBouton"), icone: "bell" },
  ];
  const guide = (id: string, titre: string, etapes: Etape[]) => (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-card border border-card-line bg-card p-4"
    >
      <h2 id={id} className="text-title font-bold text-foreground">
        {titre}
      </h2>
      <ol className="flex flex-col gap-3">
        {etapes.map((e, i) => (
          <li key={e.texte} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-meta font-bold text-primary-foreground"
            >
              {i + 1}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-item text-foreground">{e.texte}</span>
              {/* L'image de l'étape : le bouton à toucher, tel qu'il apparaît sur le téléphone */}
              <span
                aria-hidden="true"
                className="inline-flex items-center gap-2 self-start rounded-button border border-border bg-muted px-3 py-2 text-small font-semibold text-foreground"
              >
                <Icon name={e.icone} className="size-5 text-primary" />
                {e.bouton}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );

  return (
    <>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4.5 px-5 pt-safe pb-tabbar">
        <header className="flex items-center gap-2.5 pt-4">
          <Link
            href={person ? "/moi/reglages" : "/"}
            aria-label={t("retour")}
            className="flex size-button shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Icon name="chevron-left" className="size-5" />
          </Link>
          <h1 className="text-display font-extrabold text-foreground">{t("titre")}</h1>
        </header>
        <p className="text-item text-foreground">{t("intro", { eglise: community.name })}</p>
        <BoutonInstaller />
        {guide("guide-iphone", t("iphone.titre"), iphone)}
        <p className="text-small text-muted-foreground">{t("iphone.notifications")}</p>
        {guide("guide-android", t("android.titre"), android)}
      </main>
      {person !== null && <BarreFidele />}
    </>
  );
}
