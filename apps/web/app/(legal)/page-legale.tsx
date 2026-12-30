import { getMessages, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentCommunity } from "../../lib/community";
import { PiedLegal } from "../pied-legal";
import { lireSectionsLegales } from "./sections";

// Pages légales (Politique de confidentialité, Conditions d'utilisation) : publiques, sans session, au nom de l'église.
// Le texte vit dans fr.json (legal.<page>.sections) : une section = un titre, puis des paragraphes (p1, p2…) et des
// listes (liste…), dans l'ordre du fichier. Version PROPOSÉE, marquée comme telle, jusqu'au texte adopté par l'église
// (V08-11, V10-01). Décision 19 : rien de l'église au-delà de son nom.
export async function PageLegale({ page }: { page: "confidentialite" | "conditions" }) {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const [t, commun, messages] = await Promise.all([
    getTranslations(`legal.${page}`),
    getTranslations("legal.commun"),
    getMessages(),
  ]);
  // Les sections sont un arbre (pas une clé de texte) : on les lit dans les messages de la langue active
  const sections = lireSectionsLegales(messages.legal[page].sections);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-5 pt-safe pb-safe">
      <div className="flex flex-col gap-4 pt-10">
        <Link
          prefetch={false}
          href="/"
          className="inline-flex min-h-11 items-center self-start text-small font-semibold text-primary underline underline-offset-4"
        >
          {commun("retour")}
        </Link>
        <h1 className="text-display font-extrabold break-words text-foreground">{t("titre")}</h1>
        <p className="text-small text-muted-foreground">{commun("miseAJour")}</p>
        <p
          role="note"
          className="rounded-card border border-card-line bg-card p-4 text-small text-foreground"
        >
          {commun("provisoire")}
        </p>
        <p className="text-item leading-normal text-muted-foreground">
          {t("intro", { eglise: community.name })}
        </p>
      </div>
      <nav
        aria-labelledby="legal-sommaire"
        className="flex flex-col gap-1 rounded-card border border-card-line bg-card p-4"
      >
        <h2 id="legal-sommaire" className="text-item font-semibold text-foreground">
          {commun("sommaire")}
        </h2>
        <ol className="flex flex-col">
          {sections.map((section, index) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="inline-flex min-h-11 items-center text-small text-primary underline-offset-4 hover:underline"
              >
                {commun("titreNumerote", { numero: index + 1, titre: section.titre })}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {sections.map((section, index) => (
        <section
          key={section.id}
          id={section.id}
          className="flex scroll-mt-6 flex-col gap-3"
          aria-labelledby={`${section.id}-titre`}
        >
          <h2 id={`${section.id}-titre`} className="text-title font-bold text-foreground">
            {commun("titreNumerote", { numero: index + 1, titre: section.titre })}
          </h2>
          {section.blocs.map((bloc) =>
            bloc.type === "texte" ? (
              <p key={bloc.cle} className="text-copy leading-normal text-foreground">
                {bloc.texte}
              </p>
            ) : (
              <ul key={bloc.cle} className="flex list-disc flex-col gap-2 pl-5">
                {bloc.points.map((point) => (
                  <li key={point} className="text-copy leading-normal text-foreground">
                    {point}
                  </li>
                ))}
              </ul>
            ),
          )}
        </section>
      ))}
      <PiedLegal className="mt-auto flex flex-col gap-1 pt-6 pb-6" />
    </main>
  );
}
