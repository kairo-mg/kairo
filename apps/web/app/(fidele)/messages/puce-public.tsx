import { getTranslations } from "next-intl/server";

// V06-09 · L'étiquette du public d'un message (planche « accueil ») : « Toute l'église » en rouge, un groupe en doré.
export async function PucePublic({ type, nom }: { type: string | null; nom: string | null }) {
  const t = await getTranslations("fidele.messages.public");
  const eglise = type !== "tribe" && type !== "department";
  const texte = type === "leaders" ? t("leaders") : eglise ? t("church") : (nom ?? t("groupe"));
  return (
    <span
      className={`inline-flex self-start rounded-tag px-2 py-0.5 text-meta font-semibold ${
        eglise ? "bg-destructive/10 text-destructive" : "bg-warning/20 text-foreground"
      }`}
    >
      {texte}
    </span>
  );
}
