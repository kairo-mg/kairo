import type { Community } from "@kairo/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

// On teste ce que le layout fait du thème : il pose les variables sur <html>, rien d'autre.
// La recherche de la communauté (getCurrentCommunity), la police (next/font) et le CSS sont remplacés.
const { getCurrentCommunity } = vi.hoisted(() => ({ getCurrentCommunity: vi.fn() }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../app/fonts", () => ({ montserrat: { variable: "police-test" } }));
vi.mock("../app/globals.css", () => ({}));

import RootLayout, { viewport } from "../app/layout";

const COMMUNAUTE: Community = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logoPath: null,
  primaryColor: "#006C69",
  defaultLocale: "fr",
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

  it("garde la langue, la police et le contenu", async () => {
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    const element = (await RootLayout({ children: "contenu" })) as {
      props: Record<string, unknown>;
    };
    expect(element.props.lang).toBe("fr");
    expect(element.props.className).toBe("police-test");
  });
});

describe("viewport", () => {
  it("demande viewport-fit=cover : sans lui, les zones sûres d'un téléphone valent zéro", () => {
    expect(viewport.viewportFit).toBe("cover");
    expect(viewport.width).toBe("device-width");
  });
});
