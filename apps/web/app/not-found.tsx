import { getTranslations } from "next-intl/server";

// Page affichée quand une adresse n'existe pas sur le site d'une église connue. Sans ce fichier, Next affiche son
// propre texte, en anglais (règle 14). Le titre est rendu ici : une réponse 404 ne passe pas par generateMetadata.
export default async function NotFound() {
  const t = await getTranslations("neutre.pageIntrouvable");
  return (
    <>
      <title>{t("titre")}</title>
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="max-w-md space-y-3">
          <h1 className="text-2xl font-semibold text-neutral-900">{t("titre")}</h1>
          <p className="text-base text-neutral-700">{t("texte")}</p>
        </div>
      </main>
    </>
  );
}
