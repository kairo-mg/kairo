import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentCommunity } from "../../lib/community";
import { PiedLegal } from "../pied-legal";

// Pages légales (Confidentialité, Conditions d'utilisation) : publiques, sans session, au nom de l'église. Texte
// PROVISOIRE, marqué comme tel, jusqu'au texte adopté par l'église (V08-11, avant la 0.8.0). Décision 19 : rien de
// l'église au-delà de son nom.
const SECTIONS = { confidentialite: 5, conditions: 4 } as const;

export async function PageLegale({ page }: { page: keyof typeof SECTIONS }) {
  const community = await getCurrentCommunity();
  if (community === null) notFound();
  const [t, commun] = await Promise.all([
    getTranslations(`legal.${page}`),
    getTranslations("legal.commun"),
  ]);
  const numeros = Array.from({ length: SECTIONS[page] }, (_, i) => i + 1);
  // Les clés section1… existent dans les deux pages ; la 5e, seulement en confidentialité (SECTIONS le garantit)
  const cle = (n: number, partie: "Titre" | "Texte") => `section${n}${partie}` as "section1Titre";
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
      {numeros.map((n) => (
        <section key={n} className="flex flex-col gap-2" aria-labelledby={`legal-${n}`}>
          <h2 id={`legal-${n}`} className="text-title font-bold text-foreground">
            {t(cle(n, "Titre"))}
          </h2>
          <p className="text-copy leading-normal text-foreground">{t(cle(n, "Texte"))}</p>
        </section>
      ))}
      <PiedLegal className="mt-auto flex flex-col gap-1 pt-6 pb-6" />
    </main>
  );
}
