import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getCurrentCommunity } from "../../../lib/community";
import { PageLegale } from "../page-legale";

export async function generateMetadata(): Promise<Metadata> {
  const [community, t] = await Promise.all([
    getCurrentCommunity(),
    getTranslations("legal.confidentialite"),
  ]);
  return {
    title: community ? t("titreOnglet", { eglise: community.name }) : t("titre"),
    robots: { index: false, follow: false },
  };
}

export default function Page() {
  return <PageLegale page="confidentialite" />;
}
