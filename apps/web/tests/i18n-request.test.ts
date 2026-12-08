import type { Community } from "@kairo/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

// La configuration de next-intl : quelle langue et quels textes pour une requête.
// getRequestConfig renvoie simplement la fonction qu'on lui donne : on l'appelle directement.
const { getCurrentCommunity } = vi.hoisted(() => ({ getCurrentCommunity: vi.fn() }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("next-intl/server", () => ({ getRequestConfig: (fonction: unknown) => fonction }));
// L'en-tête Accept-Language du navigateur (Lot V1b : la région du téléphone pour les heures et les dates)
const entete = vi.hoisted(() => ({ langue: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers(entete.langue === null ? {} : { "accept-language": entete.langue }),
}));

import { loadMessages } from "@kairo/i18n";
import configuration from "../i18n/request";

const COMMUNAUTE: Community = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logoPath: null,
  primaryColor: "#006C69",
  defaultLocale: "fr",
  cell: "ca-central",
  theme: {},
};

const executer = () =>
  (configuration as unknown as () => Promise<{ locale: string; messages: unknown }>)();

beforeEach(() => {
  getCurrentCommunity.mockReset();
  entete.langue = null;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("i18n/request.ts", () => {
  it("une communauté française : français et textes du français", async () => {
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    const { locale, messages } = await executer();
    expect(locale).toBe("fr");
    expect(messages).toEqual(loadMessages("fr"));
  });

  it.each(["en", "es"] as const)(
    "une communauté %s, langue PRÉVUE mais pas active : reste en français (lang fr, textes français)",
    async (langue) => {
      getCurrentCommunity.mockResolvedValue({ ...COMMUNAUTE, defaultLocale: langue });
      const { locale, messages } = await executer();
      expect(locale).toBe("fr");
      expect(messages).toEqual(loadMessages("fr"));
    },
  );

  it("aucune communauté (adresse inconnue, panne) : le français de la plateforme", async () => {
    getCurrentCommunity.mockResolvedValue(null);
    expect((await executer()).locale).toBe("fr");
  });

  it("une valeur piégée dans la base ne fait jamais charger un autre fichier", async () => {
    getCurrentCommunity.mockResolvedValue({
      ...COMMUNAUTE,
      defaultLocale: "../../etc/passwd" as never,
    });
    const { locale, messages } = await executer();
    expect(locale).toBe("fr");
    expect(messages).toEqual(loadMessages("fr"));
  });

  it("ne journalise rien quand tout va bien", async () => {
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    await executer();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("un téléphone québécois : la région s'ajoute (fr-CA), les textes restent ceux du français", async () => {
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    entete.langue = "fr-CA,fr;q=0.9,en;q=0.8";
    const { locale, messages } = await executer();
    expect(locale).toBe("fr-CA");
    expect(messages).toEqual(loadMessages("fr"));
  });

  it("un téléphone en anglais ne change pas la langue de l'église", async () => {
    getCurrentCommunity.mockResolvedValue(COMMUNAUTE);
    entete.langue = "en-US,en;q=0.9";
    expect((await executer()).locale).toBe("fr");
  });
});
