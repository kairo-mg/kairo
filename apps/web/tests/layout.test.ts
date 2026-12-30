import type { Community } from "@kairo/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

// On teste ce que le layout fait du thème : il pose les variables sur <html>, rien d'autre.
// La recherche de la communauté (getCurrentCommunity), la police (next/font) et le CSS sont remplacés.
const { getCurrentCommunity, getLocale, getMessages } = vi.hoisted(() => ({
  getCurrentCommunity: vi.fn(),
  getLocale: vi.fn(),
  getMessages: vi.fn(),
}));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("next-intl/server", () => ({ getLocale, getMessages }));
vi.mock("next-intl", () => ({ NextIntlClientProvider: "fournisseur-de-test" }));
vi.mock("../app/fonts", () => ({
  montserrat: { variable: "police-test" },
  sourceSerif: { variable: "police-citation" },
}));
vi.mock("../app/globals.css", () => ({}));

import RootLayout, { generateMetadata, generateViewport } from "../app/layout";
import { Annonces } from "../app/annonces";
import { ServiceWorker } from "../app/service-worker";

const COMMUNAUTE: Community = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logoPath: null,
  primaryColor: "#006C69",
  defaultLocale: "fr",
  cell: "ca-central",
  theme: { "brand-secondary": "#CEAD1E", "surface-muted": "#D6D1CE" },
};

// Le layout est une fonction asynchrone qui renvoie un élément : on lit ses propriétés, sans l'afficher
async function balisHtml(communaute: Community | null) {
  getCurrentCommunity.mockResolvedValue(communaute);
  const element = (await RootLayout({ children: null })) as {
    type: string;
    props: Record<string, unknown>;
  };
  return element;
}

beforeEach(() => {
  getCurrentCommunity.mockReset();
  getLocale.mockReset();
  getLocale.mockResolvedValue("fr");
  getMessages.mockReset();
  getMessages.mockResolvedValue({
    legal: { pied: { conditions: "Conditions" } },
    fidele: { titre: "Accueil" },
  });
});

describe("layout racine", () => {
  it("pose les variables du thème de la communauté sur <html>", async () => {
    const html = await balisHtml(COMMUNAUTE);
    expect(html.type).toBe("html");
    expect(html.props.style).toEqual({
      "--brand-primary": "#006C69",
      "--brand-secondary": "#CEAD1E",
      "--surface-muted": "#D6D1CE",
      "--brand-primary-foreground": "#FFFFFF",
    });
  });

  it("deux communautés, deux apparences, un seul code", async () => {
    const a = await balisHtml(COMMUNAUTE);
    const b = await balisHtml({ ...COMMUNAUTE, primaryColor: "#5B2A86", theme: {} });
    expect((a.props.style as Record<string, string>)["--brand-primary"]).toBe("#006C69");
    expect((b.props.style as Record<string, string>)["--brand-primary"]).toBe("#5B2A86");
  });

  it("sans communauté (adresse inconnue, panne) : aucune variable de marque", async () => {
    const html = await balisHtml(null);
    expect(html.props.style).toEqual({});
  });

  it("n'injecte QUE des variables CSS dont la valeur est une couleur #rrggbb", async () => {
    const html = await balisHtml({
      ...COMMUNAUTE,
      // Même si la base laissait passer une valeur piégée, elle ne sort pas
      theme: { "brand-secondary": "red; background:url(https://exemple.com/x)" } as never,
    });
    for (const [nom, valeur] of Object.entries(html.props.style as Record<string, string>)) {
      expect(nom).toMatch(/^--[a-z0-9-]+$/);
      expect(valeur).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it("la langue de <html> vient de next-intl, jamais d'une valeur écrite en dur", async () => {
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    getLocale.mockResolvedValue("fr");
    expect(
      ((await RootLayout({ children: null })) as { props: Record<string, unknown> }).props.lang,
    ).toBe("fr");
    // Si la langue changeait un jour, l'attribut la suivrait : c'est ce qui le distingue d'un « fr » écrit dans le code
    getLocale.mockResolvedValue("en");
    expect(
      ((await RootLayout({ children: null })) as { props: Record<string, unknown> }).props.lang,
    ).toBe("en");
  });

  it("garde la police et enveloppe le contenu dans le fournisseur de traductions", async () => {
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    const html = (await RootLayout({ children: "contenu" })) as {
      props: {
        className: string;
        children: {
          props: {
            children: [
              {
                type: string;
                props: {
                  messages: Record<string, unknown>;
                  children: { type: unknown; props: { children: string } };
                };
              },
              { type: unknown },
            ];
          };
        };
      };
    };
    expect(html.props.className).toBe("police-test police-citation");
    const [fournisseur, serviceWorker] = html.props.children.props.children;
    expect(fournisseur.type).toBe("fournisseur-de-test");
    // Les textes légaux restent sur le serveur (pages rendues par le serveur, décision 19) ; le reste part au navigateur
    expect(fournisseur.props.messages).toEqual({ fidele: { titre: "Accueil" } });
    // V06-17 · L'enregistrement du service worker, sur toutes les pages
    expect(serviceWorker.type).toBe(ServiceWorker);
    // Lot U · Le bandeau de confirmation enveloppe toutes les pages, dans le fournisseur de traductions (ses textes)
    expect(fournisseur.props.children.type).toBe(Annonces);
    expect(fournisseur.props.children.props.children).toBe("contenu");
  });
});

describe("viewport", () => {
  it("laisse le zoom manuel disponible : le confort de saisie ne doit pas bloquer l’accessibilité", async () => {
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    const viewport = await generateViewport();
    expect(viewport.userScalable).not.toBe(false);
    expect(viewport.maximumScale).toBeUndefined();
  });

  it("demande viewport-fit=cover : sans lui, les zones sûres d'un téléphone valent zéro", async () => {
    getCurrentCommunity.mockResolvedValue(null);
    const viewport = await generateViewport();
    expect(viewport.viewportFit).toBe("cover");
    expect(viewport.width).toBe("device-width");
  });

  it("V06-17 : la barre du téléphone prend le fond de la page de l'église, jamais sa couleur principale", async () => {
    getCurrentCommunity.mockResolvedValue({
      ...COMMUNAUTE,
      theme: { surface: "#FFFFFF", "surface-page": "#F3F6F5" },
    });
    expect((await generateViewport()).themeColor).toBe("#F3F6F5");
    // Sans fond de page : la surface
    getCurrentCommunity.mockResolvedValue({ ...COMMUNAUTE, theme: { surface: "#FFFFFF" } });
    expect((await generateViewport()).themeColor).toBe("#FFFFFF");
    // Sans thème : celle du navigateur (la couleur principale n'est jamais prise)
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    expect((await generateViewport()).themeColor).toBeUndefined();
    getCurrentCommunity.mockResolvedValue(null);
    expect((await generateViewport()).themeColor).toBeUndefined();
  });
});

describe("l'application installable (V06-17)", () => {
  it("l'iPhone reçoit l'icône et le nom de l'église", async () => {
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    const metadata = await generateMetadata();
    expect(metadata.icons).toEqual({
      apple: [{ url: "/icone/180", sizes: "180x180", type: "image/png" }],
    });
    expect(metadata.appleWebApp).toMatchObject({ capable: true, title: "Vases d'honneur" });
  });
});
