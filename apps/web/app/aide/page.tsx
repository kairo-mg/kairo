import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentCommunity } from "../../lib/community";
import { PiedLegal } from "../pied-legal";

// Aide à la connexion : publique, sans session, au nom de l'église (comme Confidentialité et Conditions). Elle explique
// les vrais parcours : la première inscription par le code QR, le lien personnel de l'accueil, la reconnexion par code,
// l'installation et l'entrée des responsables. Décision 19 : rien de l'église au-delà de son nom. Jamais indexée.
export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([getCurrentCommunity(), getTranslations("legal.aide")]);
  return {
    title: community ? t("titreOnglet", { eglise: community.name }) : t("titre"),
    robots: { index: false, follow: false },
  };
}

// Les sections, dans l'ordre de la page : leur ancre et le nombre d'étapes numérotées (0 : un texte seul)
const SECTIONS = [
  { cle: "premiere", ancre: "premiere-fois", etapes: 4 },
  { cle: "absent", ancre: "lien-personnel", etapes: 0 },
  { cle: "retour", ancre: "deja-un-compte", etapes: 3 },
  { cle: "installer", ancre: "installer", etapes: 0 },
  { cle: "responsables", ancre: "responsables", etapes: 3 },
] as const;
type Cle = (typeof SECTIONS)[number]["cle"];
const LIENS: Partial<Record<Cle, string>> = {
  retour: "/connexion",
  installer: "/installer",
  responsables: "/admin/connexion",
};
const QUESTIONS = [1, 2, 3, 4, 5] as const;

const LIEN =
  "inline-flex min-h-11 items-center self-start text-small font-semibold text-primary underline underline-offset-4";

export default async function AidePage() {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const [t, commun] = await Promise.all([
    getTranslations("legal.aide"),
    getTranslations("legal.commun"),
  ]);
  // Les clés existent pour chaque section qui les annonce (SECTIONS le garantit) : next-intl veut une clé littérale
  const texte = (cle: string) => t(cle as "titre");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-8 px-5 pt-safe pb-safe">
      <div className="flex flex-col gap-4 pt-10">
        <Link prefetch={false} href="/" className={LIEN}>
          {commun("retour")}
        </Link>
        <h1 className="text-display font-extrabold break-words text-foreground">{t("titre")}</h1>
        <p className="text-item leading-normal text-muted-foreground">
          {t("intro", { eglise: community.name })}
        </p>
        <nav
          aria-labelledby="aide-sommaire"
          className="flex flex-col gap-1 rounded-card border border-card-line bg-card p-4"
        >
          <h2 id="aide-sommaire" className="text-meta font-bold text-muted-foreground uppercase">
            {t("sommaire")}
          </h2>
          <ul className="flex flex-col">
            {SECTIONS.map(({ cle, ancre }) => (
              <li key={cle}>
                <a
                  href={`#${ancre}`}
                  className="inline-flex min-h-11 items-center text-copy font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {texte(`${cle}.titre`)}
                </a>
              </li>
            ))}
            <li>
              <a
                href="#problemes"
                className="inline-flex min-h-11 items-center text-copy font-semibold text-primary underline-offset-4 hover:underline"
              >
                {t("problemes.titre")}
              </a>
            </li>
          </ul>
        </nav>
      </div>

      {SECTIONS.map(({ cle, ancre, etapes }) => (
        <section
          key={cle}
          id={ancre}
          aria-labelledby={`${ancre}-titre`}
          className="flex scroll-mt-6 flex-col gap-3"
        >
          <h2 id={`${ancre}-titre`} className="text-title font-bold text-foreground">
            {texte(`${cle}.titre`)}
          </h2>
          <p className="text-copy leading-normal text-muted-foreground">{texte(`${cle}.texte`)}</p>
          {etapes > 0 && (
            <ol className="flex flex-col gap-3">
              {Array.from({ length: etapes }, (_, i) => i + 1).map((n) => (
                <li
                  key={n}
                  className="flex items-start gap-3 rounded-card border border-card-line bg-card p-4"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-small font-bold text-primary-foreground"
                  >
                    {n}
                  </span>
                  <span className="text-copy leading-normal text-foreground">
                    {texte(`${cle}.etape${n}`)}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {cle === "premiere" && (
            <p
              role="note"
              className="rounded-card border border-card-line bg-card p-4 text-small text-foreground"
            >
              {t("premiere.note")}
            </p>
          )}
          {cle === "installer" && (
            <ul className="flex flex-col gap-2 text-copy leading-normal text-foreground">
              <li>{t("installer.iphone")}</li>
              <li>{t("installer.android")}</li>
            </ul>
          )}
          {LIENS[cle] && (
            <Link prefetch={false} href={LIENS[cle]} className={LIEN}>
              {texte(`${cle}.lien`)}
            </Link>
          )}
        </section>
      ))}

      <section
        id="problemes"
        aria-labelledby="problemes-titre"
        className="flex scroll-mt-6 flex-col gap-3"
      >
        <h2 id="problemes-titre" className="text-title font-bold text-foreground">
          {t("problemes.titre")}
        </h2>
        <div className="flex flex-col gap-2">
          {QUESTIONS.map((n) => (
            <details key={n} className="rounded-card border border-card-line bg-card px-4">
              <summary className="flex min-h-11 cursor-pointer items-center py-2 text-copy font-semibold text-foreground">
                {t(`problemes.q${n}`)}
              </summary>
              <p className="pb-4 text-copy leading-normal text-muted-foreground">
                {t(`problemes.r${n}`)}
              </p>
            </details>
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-2">
        <p
          role="note"
          className="rounded-card border border-card-line bg-card p-4 text-small text-foreground"
        >
          {t("securite")}
        </p>
        <p className="text-center text-small text-muted-foreground">{t("contact")}</p>
      </div>
      <PiedLegal className="mt-auto flex flex-col gap-1 pt-6 pb-6" />
    </main>
  );
}
