import { themeVariables } from "@kairo/core";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import type { CSSProperties, ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { hexColorSchema } from "@kairo/core";
import { getCurrentCommunity } from "../lib/community";
import { sansTextesLegaux } from "../lib/messages-client";
import { montserrat, sourceSerif } from "./fonts";
import { Annonces } from "./annonces";
import { ServiceWorker } from "./service-worker";
import "./globals.css";

// viewport-fit=cover : sans lui, les zones sûres d'un téléphone (encoche, barre du bas) valent toujours zéro, et
// l'utilitaire « pb-safe » du thème ne sert à rien.
// V06-17 · La couleur de la barre du téléphone (heure, batterie) : le FOND DE LA PAGE de l'église (surface-page, sinon
// surface), comme sur la planche et dans les applications natives : la barre se fond dans l'écran au lieu d'en être
// séparée par un bandeau de la couleur principale. Sans thème, celle du navigateur.
export async function generateViewport(): Promise<Viewport> {
  const community = await getCurrentCommunity();
  const couleur = hexColorSchema.safeParse(
    community?.theme["surface-page"] ?? community?.theme.surface,
  );
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    // Lot P4 · Android : le clavier RÉDUIT la page au lieu de la recouvrir, le bouton d'envoi reste atteignable
    interactiveWidget: "resizes-content",
    ...(couleur.success ? { themeColor: couleur.data } : {}),
  };
}

// V06-17 · L'application installable : le manifeste (app/manifest.ts) est relié par Next.js ; l'iPhone, lui, lit encore
// ses propres balises (icône de l'écran d'accueil, nom, ouverture sans barre d'adresse).
export async function generateMetadata(): Promise<Metadata> {
  const community = await getCurrentCommunity();
  return {
    icons: { apple: [{ url: "/icone/180", sizes: "180x180", type: "image/png" }] },
    appleWebApp: { capable: true, title: community?.name, statusBarStyle: "default" },
  };
}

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

  // Les pages légales sont rendues par le serveur : leurs textes (une vingtaine de Ko) n'ont pas à partir dans chaque
  // page vers le navigateur. Elles parlent aussi du Québec (la loi applicable), ce que la connexion ne doit pas montrer
  // (décision 19).
  const messagesClient = sansTextesLegaux(await getMessages());

  return (
    <html lang={locale} className={`${montserrat.variable} ${sourceSerif.variable}`} style={theme}>
      <body>
        {/* Les composants client reçoivent ainsi la langue et les textes (next-intl), sauf les textes légaux */}
        <NextIntlClientProvider messages={messagesClient}>
          {/* Le bandeau de confirmation après un clic (annonces.tsx) */}
          <Annonces>{children}</Annonces>
        </NextIntlClientProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
