// Test d'intégration : getCommunityByHost et getCell contre la VRAIE base locale (et ses données de test).
// Les tests avec de fausses données ne prouvent pas que la fonction SQL et ce code parlent le même langage.
//
// Comment lancer, depuis la racine :  pnpm supabase start  puis  pnpm db:reset  puis  pnpm test:integration
//
// Si la base n'est pas là :
//   - en local, les tests sont IGNORÉS (on peut travailler sans Docker) ;
//   - en CI, ils ÉCHOUENT : une CI verte sans la base ne prouverait rien.
import type { TestContext } from "vitest";
import { describe, expect, it } from "vitest";
import { getCell, getPublicStorageUrl } from "./cells";
import { getCommunityByHost } from "./community";
import { contrastRatio, BLANC } from "./contrast";
import { THEME_ROLES } from "./schemas/theme";
import { FONT_STACKS, themeVariables } from "./theme";

// Ce paquet n'a volontairement ni les types du DOM ni ceux de Node (ils cacheraient du code incompatible avec
// l'Edge) : on déclare ici, pour ce seul test, le peu dont il a besoin.
type Reponse = { status: number; headers: { get(nom: string): string | null } };
const globale = globalThis as unknown as {
  process?: { env?: Record<string, string | undefined> };
  fetch: (
    adresse: string,
    options?: { headers?: Record<string, string>; signal?: unknown },
  ) => Promise<Reponse>;
  AbortSignal: { timeout(ms: number): unknown };
};
const fetch = globale.fetch;
const env = globale.process?.env ?? {};
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const enCI = env.CI === "true" || env.CI === "1";

async function baseDisponible(): Promise<boolean> {
  if (!url || !key) return false;
  try {
    const reponse = await fetch(`${url}/rest/v1/`, {
      headers: { apikey: key },
      signal: globale.AbortSignal.timeout(3000),
    });
    return reponse.status < 500;
  } catch {
    return false;
  }
}

async function exigerBase(ctx: TestContext): Promise<void> {
  if (await baseDisponible()) return;
  if (enCI) {
    throw new Error(
      "CI : la base Supabase n'est pas joignable. Démarrer supabase, charger les données de test (db reset), " +
        "puis définir NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }
  ctx.skip("la base locale ne tourne pas (pnpm supabase start)");
}

describe("avec la vraie base locale", () => {
  it("vdh.localhost : Vases d'honneur, couleur de la charte, logo", async (ctx) => {
    await exigerBase(ctx);
    const reponse = await getCommunityByHost("vdh.localhost");
    expect(reponse.status).toBe("found");
    if (reponse.status !== "found") return;
    expect(reponse.community.name).toBe("Vases d'honneur");
    expect(reponse.community.primaryColor).toBe("#006C69");
    expect(reponse.community.defaultLocale).toBe("fr");
    expect(reponse.community.logoPath).toMatch(/^communities\/.+\/logo\.png$/);
  });

  it("eglise-test.localhost : une autre apparence et pas de logo", async (ctx) => {
    await exigerBase(ctx);
    const reponse = await getCommunityByHost("eglise-test.localhost");
    expect(reponse.status).toBe("found");
    if (reponse.status !== "found") return;
    expect(reponse.community.primaryColor).not.toBe("#006C69");
    expect(reponse.community.logoPath).toBeNull();
  });

  it("majuscules et port : la même communauté", async (ctx) => {
    await exigerBase(ctx);
    const simple = await getCommunityByHost("vdh.localhost");
    const sale = await getCommunityByHost("VDH.localhost:3000");
    expect(sale).toEqual(simple);
  });

  it("un domaine inconnu : unknown", async (ctx) => {
    await exigerBase(ctx);
    expect(await getCommunityByHost("inconnu.localhost")).toEqual({ status: "unknown" });
  });

  it("le logo trouvé existe dans le compartiment public (adresse construite par getPublicStorageUrl)", async (ctx) => {
    await exigerBase(ctx);
    const reponse = await getCommunityByHost("vdh.localhost");
    if (reponse.status !== "found" || reponse.community.logoPath === null) {
      throw new Error("vdh.localhost devrait avoir un logo");
    }
    const logo = await fetch(getPublicStorageUrl("branding", reponse.community.logoPath));
    expect(logo.status).toBe(200);
    expect(logo.headers.get("content-type")).toBe("image/png");
  });

  it("getCell renvoie un client qui parle à la base de ca-central", async (ctx) => {
    await exigerBase(ctx);
    const client = getCell({ id: "0c000000-0000-4000-8000-000000000001", cell: "ca-central" });
    const { data, error } = await client.rpc("get_community_theme", { p_host: "vdh.localhost" });
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it("le thème de l'Église test est lu, valide, et devient des variables CSS", async (ctx) => {
    await exigerBase(ctx);
    const reponse = await getCommunityByHost("eglise-test.localhost");
    expect(reponse.status).toBe("found");
    if (reponse.status !== "found") return;
    expect(reponse.community.theme).toEqual({
      "brand-secondary": "#E6B800",
      "surface-muted": "#EFE9F5",
      "accent-1": "#2A9D8F",
      "font-heading": "system",
      "font-body": "system",
    });
    expect(themeVariables(reponse.community)).toEqual({
      "--brand-primary": "#5B2A86",
      "--brand-secondary": "#E6B800",
      "--surface-muted": "#EFE9F5",
      "--accent-1": "#2A9D8F",
      "--brand-primary-foreground": "#FFFFFF",
      "--font-heading": FONT_STACKS.system,
      "--font-body": FONT_STACKS.system,
    });
  });

  it("Vases d'honneur : le thème complet de la charte, polices comprises (V01-20)", async (ctx) => {
    await exigerBase(ctx);
    const reponse = await getCommunityByHost("vdh.localhost");
    if (reponse.status !== "found") throw new Error("vdh.localhost devrait être trouvée");
    const { theme } = reponse.community;
    // brand-primary reste dans primary_color : dix-sept couleurs dans le thème, et les deux polices
    expect(reponse.community.primaryColor).toBe("#006C69");
    expect(theme["brand-primary"]).toBeUndefined();
    for (const role of THEME_ROLES.filter((r) => r !== "brand-primary")) {
      expect(theme[role], role).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(theme["font-heading"]).toBe("montserrat");
    expect(theme["font-body"]).toBe("montserrat");
  });

  // Les couleurs de la charte, relues DANS LA BASE, assemblées comme globals.css les assemble (variables de shadcn/ui).
  // Si quelqu'un change une couleur des données de test, ce test dit quelle paire devient illisible.
  // 4,5 : 1 pour du texte (cahier 6.5) ; 3 : 1 pour un contour ou un élément large (WCAG 1.4.11).
  it("Vases d'honneur : chaque paire texte / fond utilisée par l'interface est lisible", async (ctx) => {
    await exigerBase(ctx);
    const reponse = await getCommunityByHost("vdh.localhost");
    if (reponse.status !== "found") throw new Error("vdh.localhost devrait être trouvée");
    const v = themeVariables(reponse.community);
    const lire = (nom: `--${string}`): string => {
      const valeur = v[nom];
      if (valeur === undefined) throw new Error(`${nom} manque dans le thème de Vases d'honneur`);
      return valeur;
    };

    const paires: [string, `--${string}`, `--${string}`, number][] = [
      [
        "bouton principal (primary-foreground sur primary)",
        "--brand-primary-foreground",
        "--brand-primary",
        4.5,
      ],
      ["texte principal (foreground = text-strong sur surface)", "--text-strong", "--surface", 4.5],
      ["texte courant (muted-foreground = text-body sur surface)", "--text-body", "--surface", 4.5],
      [
        "bouton secondaire (brand-primary-dark sur surface-muted)",
        "--brand-primary-dark",
        "--surface-muted",
        4.5,
      ],
      [
        "texte sur warm grey (text-strong sur surface-muted)",
        "--text-strong",
        "--surface-muted",
        4.5,
      ],
      [
        "titre vert sur fond clair (brand-primary sur surface)",
        "--brand-primary",
        "--surface",
        4.5,
      ],
      ["erreur (destructive = danger sur surface)", "--danger", "--surface", 4.5],
      ["avertissement (text-strong sur warning)", "--text-strong", "--warning", 4.5],
      ["contour d'un champ (input = text-body sur surface)", "--text-body", "--surface", 3],
      // Socle de la planche : le fond de la page est gris clair (surface-page)
      [
        "texte principal sur le fond de page (text-strong sur surface-page)",
        "--text-strong",
        "--surface-page",
        4.5,
      ],
      [
        "texte courant sur le fond de page (text-body sur surface-page)",
        "--text-body",
        "--surface-page",
        4.5,
      ],
      [
        "texte vert sur le fond de page (brand-primary sur surface-page)",
        "--brand-primary",
        "--surface-page",
        4.5,
      ],
      ["anneau de focus (ring = brand-primary sur surface)", "--brand-primary", "--surface", 3],
    ];
    for (const [usage, texte, fond, minimum] of paires) {
      expect(contrastRatio(lire(texte), lire(fond)), usage).toBeGreaterThanOrEqual(minimum);
    }

    // Adaptations de la charte : ces paires-là sont ILLISIBLES, c'est pourquoi l'interface ne les emploie pas
    // (globals.css). Si elles devenaient lisibles, la charte aurait changé : relire les adaptations.
    expect(
      contrastRatio(lire("--brand-secondary"), lire("--surface")),
      "jaune doré sur blanc",
    ).toBeLessThan(4.5);
    // Depuis le socle de la planche (décision 31), le gris des onglets (#E7EDEB) remplace le warm grey : le texte gris
    // s'y lit (≥ 4,5 : 1), l'adaptation 4 de la charte ne s'applique plus tant que ses couleurs attendent.
    expect(
      contrastRatio(lire("--text-body"), lire("--surface-muted")),
      "texte gris sur le gris des onglets",
    ).toBeGreaterThanOrEqual(4.5);
  });

  // Garde-fou de la fiche V01-10 pour les données de test : la couleur principale doit se lire sur du blanc
  it.for(["vdh.localhost", "eglise-test.localhost"])(
    "%s : la couleur principale atteint 4,5 : 1 sur blanc",
    async (hote, ctx) => {
      await exigerBase(ctx);
      const reponse = await getCommunityByHost(hote);
      if (reponse.status !== "found") throw new Error(`${hote} devrait être trouvée`);
      const principale = themeVariables(reponse.community)["--brand-primary"];
      expect(principale).toBeDefined();
      expect(contrastRatio(principale as string, BLANC)).toBeGreaterThanOrEqual(4.5);
    },
  );
});
