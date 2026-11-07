import type { Metadata } from "next";
import fr from "@kairo/i18n/messages/fr.json";

// Page neutre : on ne sait pas de quelle église il s'agit, donc elle n'affiche AUCUNE information sur une
// église, ni son nom, ni son logo, ni ses couleurs (décision 19). Le texte vient de fr.json (règle 14).
// Le proxy y réécrit toute requête dont l'adresse n'est celle d'aucune communauté.
const textes = fr.neutre.adresseInconnue;

export const metadata: Metadata = {
  title: textes.titre,
  robots: { index: false, follow: false },
};

export default function AdresseInconnuePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="max-w-md space-y-3">
        <h1 className="text-2xl font-semibold text-neutral-900">{textes.titre}</h1>
        <p className="text-base text-neutral-700">{textes.texte}</p>
      </div>
    </main>
  );
}
