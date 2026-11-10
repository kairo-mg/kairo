import { themeVariables } from "@kairo/core";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import type { CSSProperties, ReactNode } from "react";
import type { Viewport } from "next";
import { getCurrentCommunity } from "../lib/community";
import { montserrat } from "./fonts";
import "./globals.css";

// viewport-fit=cover : sans lui, les zones sûres d'un téléphone (encoche, barre du bas) valent toujours zéro, et
// l'utilitaire « pb-safe » du thème ne sert à rien.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const community = await getCurrentCommunity();
  // La langue de la page (« fr »), d'après i18n/request.ts : jamais écrite en dur, car elle décrit le texte de la page
  const locale = await getLocale();

  // Le thème de la communauté : ses couleurs, posées en variables CSS sur la balise <html>. Le serveur les écrit dans
  // la page : aucun JavaScript, donc aucun « flash » de mauvaises couleurs au chargement, et le thème fonctionne même
  // si le JavaScript ne s'exécute pas.
  // Seules les valeurs #rrggbb d'une liste de noms fixes sortent de themeVariables (voir packages/core/src/theme.ts).
  //
  // EXCEPTION ÉCRITE (CLAUDE.md, règle 10) : style= est interdit dans tous les composants, sauf dans app/layout.tsx
  // pour injecter les variables CSS du thème de la communauté.
  const theme = themeVariables(community) as CSSProperties;

  return (
    <html lang={locale} className={montserrat.variable} style={theme}>
      <body>
        {/* Les composants client reçoivent ainsi la langue et les textes (next-intl) */}
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
