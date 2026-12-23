import { describe, expect, it } from "vitest";
import { appIconColors, appIconSvg } from "./icone-app";

const LOGO = "data:image/png;base64,iVBORw0KGgo=";

describe("appIconColors", () => {
  it("tire le dégradé de la couleur principale (Vases d'honneur)", () => {
    expect(appIconColors("#006C69")).toEqual({
      top: "#127674",
      middle: "#006663",
      bottom: "#004644",
      glow: "#338987",
    });
  });

  it("refuse ce qui n'est pas « #rrggbb »", () => {
    expect(appIconColors("red")).toBeNull();
    expect(appIconColors('#006C69"/><script>')).toBeNull();
  });
});

describe("appIconSvg", () => {
  it("dessine le logo en relief sur le dégradé, à la taille demandée", () => {
    const svg = appIconSvg({ size: 180, primary: "#006C69", logo: LOGO });
    expect(svg).toContain('width="180" height="180"');
    expect(svg).toContain('stop-color="#127674"');
    expect(svg).toContain(`href="${LOGO}"`);
    expect(svg).toContain('filter="url(#relief)"');
  });

  it("sans couleur principale valide, ne dessine rien (la route garde l'ancien rendu)", () => {
    expect(appIconSvg({ size: 192, primary: null, logo: LOGO })).toBeNull();
    expect(appIconSvg({ size: 192, primary: "bleu", logo: LOGO })).toBeNull();
  });

  it("n'accepte le logo qu'en données base64 d'un type image connu", () => {
    for (const logo of [
      "https://exemple.org/logo.png",
      'data:image/png;base64,AA"/><script>',
      "data:text/html;base64,AA==",
    ]) {
      const svg = appIconSvg({ size: 512, primary: "#006C69", logo });
      expect(svg).not.toContain("<image");
    }
  });

  it("sans logo, dessine le fond seul (l'initiale est posée par la route)", () => {
    const svg = appIconSvg({ size: 192, primary: "#7A1F2B", logo: null });
    expect(svg).not.toContain("<image");
    expect(svg).toContain("<rect");
  });

  it("le bord de verre n'est dessiné que sur demande (icône de l'iPhone)", () => {
    expect(appIconSvg({ size: 180, primary: "#006C69", logo: LOGO, glassEdge: true })).toContain(
      'stroke="url(#bord)"',
    );
    expect(appIconSvg({ size: 512, primary: "#006C69", logo: LOGO })).not.toContain(
      'stroke="url(#bord)"',
    );
  });
});
