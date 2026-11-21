import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getActiveChurchAuthority } from "../../../../../lib/auth";
import { WelcomeForm } from "../welcome-form";

export default async function AddMemberPage() {
  const authority = await getActiveChurchAuthority();
  if (
    !authority ||
    !(authority.isSuperAdmin || authority.roles.some((r) => r === "welcome" || r === "pastor"))
  )
    notFound();
  const t = await getTranslations("admin.welcome");
  return (
    <>
      <h1 className="text-display font-semibold text-foreground">{t("title")}</h1>
      <p className="text-item text-muted-foreground">{t("intro")}</p>
      <WelcomeForm />
    </>
  );
}
