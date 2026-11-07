import type { Metadata } from "next";
import fr from "@kairo/i18n/messages/fr.json";

// Page neutre affichée (avec le code 503) quand on n'a pas pu savoir de quelle communauté il s'agit, par
// exemple si la base est coupée. Elle ne dit JAMAIS « adresse inconnue » : une panne n'est pas une erreur
// de la personne. Aucun détail technique n'est affiché.
const textes = fr.neutre.indisponible;

export const metadata: Metadata = {
  title: textes.titre,
  robots: { index: false, follow: false },
};

export default function IndisponiblePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-md space-y-3">
        <h1 className="text-2xl font-semibold text-neutral-900">{textes.titre}</h1>
        <p className="text-base text-neutral-700">{textes.texte}</p>
      </div>
    </main>
  );
}
