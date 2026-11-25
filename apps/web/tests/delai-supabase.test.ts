import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// V01-22 : de bout en bout, avec de VRAIS serveurs HTTP locaux qui jouent le plan de contrôle.
// On traverse tout le chemin réel : getCommunityByHost -> configuration -> client Supabase -> délai maximal.

const LIGNE = {
  id: "0a000000-0000-4000-8000-000000000001",
  slug: "vdh",
  name: "Vases d'honneur",
  logo_path: null,
  primary_color: "#006C69",
  default_locale: "fr",
  theme: {},
  cell: "ca-central",
};

const serveurs: Server[] = [];

// Un serveur qui accepte les connexions et ne répond JAMAIS (une base qui ne répond pas)
function serveurMuet() {
  return demarrer(() => {});
}
// Un serveur qui répond après un certain temps
function serveurLent(ms: number, corps: unknown) {
  return demarrer((_requete, reponse) => {
    setTimeout(() => {
      reponse.setHeader("content-type", "application/json");
      reponse.end(JSON.stringify(corps));
    }, ms);
  });
}

function demarrer(gestionnaire: Parameters<typeof createServer>[1]) {
  return new Promise<string>((resolve) => {
    const serveur = createServer(gestionnaire);
    serveurs.push(serveur);
    serveur.listen(0, "127.0.0.1", () =>
      resolve(`http://127.0.0.1:${(serveur.address() as AddressInfo).port}`),
    );
  });
}

// Un module tout neuf à chaque test : getCommunityByHost garde en mémoire sa configuration et son cache
async function charger(url: string, delaiMs: string | undefined) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "cle-publique-de-test");
  // Variable absente = pas de ligne du tout (et non la chaîne « undefined »)
  if (delaiMs === undefined) delete process.env.CONTROL_PLANE_TIMEOUT_MS;
  else vi.stubEnv("CONTROL_PLANE_TIMEOUT_MS", delaiMs);
  return import("@kairo/core");
}

let avertissements: string[];

beforeEach(() => {
  avertissements = [];
  vi.spyOn(console, "warn").mockImplementation(
    (ligne: unknown) => void avertissements.push(String(ligne)),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await Promise.all(
    serveurs.splice(0).map((s) => new Promise<void>((resolve) => s.close(() => resolve()))),
  );
});

describe("une base qui ne répond jamais", () => {
  it("devient « error » au bout du délai : pas d'attente infinie, et JAMAIS « unknown »", async () => {
    const { getCommunityByHost } = await charger(await serveurMuet(), "600");
    const debut = Date.now();
    const reponse = await getCommunityByHost("vdh.localhost");
    const duree = Date.now() - debut;
    expect(reponse).toEqual({ status: "error" });
    expect(duree).toBeGreaterThanOrEqual(550);
    expect(duree).toBeLessThan(2500);
  });

  it("le proxy en fait « unavailable » (page 503), jamais « unknown » (page « Adresse inconnue »)", async () => {
    const { routeByHost } = await charger(await serveurMuet(), "500");
    expect(await routeByHost("vdh.localhost:3000", {})).toEqual({ kind: "unavailable" });
  });

  it("journalise UNE ligne de JSON : hôte, chemin nettoyé, méthode, durée, issue, délai ; jamais la requête, le corps ni la clé", async () => {
    // Lot M (25 novembre 2026) : le chemin NETTOYÉ et la méthode sont journalisés, pour trouver les appels lents.
    // Restent interdits : la chaîne de requête, le corps (l'adresse demandée y est), les en-têtes et la clé.
    const url = await serveurMuet();
    const { getCommunityByHost } = await charger(url, "500");
    await getCommunityByHost("vdh.localhost");
    const lignes = avertissements.filter((ligne) => ligne.includes("supabase.appel_lent"));
    expect(lignes).toHaveLength(1);
    const entree = JSON.parse(lignes[0] as string);
    expect(entree).toMatchObject({
      evenement: "supabase.appel_lent",
      hote: new URL(url).host,
      chemin: "/rest/v1/rpc/get_community_theme",
      methode: "POST",
      issue: "timeout",
      statut: null,
      delai_ms: 500,
    });
    expect(entree.duree_ms).toBeGreaterThanOrEqual(450);
    for (const interdit of [
      "?",
      "select=",
      "p_host",
      "cle-publique-de-test",
      "apikey",
      "Bearer",
      "@",
      "vdh.localhost",
      url, // l'adresse complète (protocole, hôte et port) n'apparaît jamais d'un seul tenant
    ]) {
      expect(lignes[0]).not.toContain(interdit);
    }
    expect(lignes[0]?.toLowerCase()).not.toContain("authorization"); // quelle que soit la casse
  });

  it("DÉCISION : pas de disjoncteur pour l'instant, donc chaque requête attend le délai, y compris pendant une panne", async () => {
    // Une erreur n'est jamais gardée (V01-08) : la deuxième requête attend, elle aussi. Un disjoncteur est une tâche
    // future (voir TACHES.md : à décider après 4 semaines de mesures en préproduction). Ce test documente le choix.
    const { getCommunityByHost } = await charger(await serveurMuet(), "500"); // 500 ms : le minimum accepté
    const debut = Date.now();
    await getCommunityByHost("vdh.localhost");
    const premiere = Date.now() - debut;
    const milieu = Date.now();
    await getCommunityByHost("vdh.localhost");
    const seconde = Date.now() - milieu;
    expect(premiere).toBeGreaterThanOrEqual(450);
    expect(seconde).toBeGreaterThanOrEqual(450);
  });

  it("deux requêtes simultanées pour la même adresse ne font qu'une attente (une seule requête vers la base)", async () => {
    const url = await serveurMuet();
    const { getCommunityByHost } = await charger(url, "500");
    await Promise.all([
      getCommunityByHost("vdh.localhost"),
      getCommunityByHost("vdh.localhost"),
      getCommunityByHost("vdh.localhost"),
    ]);
    expect(avertissements.filter((ligne) => ligne.includes("supabase.appel_lent"))).toHaveLength(1);
  });
});

describe("une base lente mais qui répond avant le délai", () => {
  it("n'est pas coupée : la réponse est utilisée, et l'appel lent est journalisé avec l'issue « ok »", async () => {
    const { getCommunityByHost } = await charger(await serveurLent(1100, [LIGNE]), "3000");
    const reponse = await getCommunityByHost("vdh.localhost");
    expect(reponse).toMatchObject({ status: "found", community: { slug: "vdh" } });
    const lignes = avertissements.filter((ligne) => ligne.includes("supabase.appel_lent"));
    expect(lignes).toHaveLength(1);
    expect(JSON.parse(lignes[0] as string)).toMatchObject({
      issue: "ok",
      statut: 200,
      delai_ms: 3000,
    });
  });

  it("le délai par défaut est de 3 s quand la variable est absente", async () => {
    const { getCommunityByHost } = await charger(await serveurLent(1100, [LIGNE]), undefined);
    await getCommunityByHost("vdh.localhost");
    const entree = JSON.parse(
      avertissements.find((ligne) => ligne.includes("supabase.appel_lent")) as string,
    );
    expect(entree.delai_ms).toBe(3000);
  });
});

describe("une base rapide", () => {
  it("ne laisse aucune trace dans le journal", async () => {
    const { getCommunityByHost } = await charger(await serveurLent(0, [LIGNE]), "3000");
    expect(await getCommunityByHost("vdh.localhost")).toMatchObject({ status: "found" });
    expect(avertissements.filter((ligne) => ligne.includes("supabase.appel_lent"))).toEqual([]);
  });

  it("une réponse vide reste « unknown » : un domaine inconnu n'est pas confondu avec une panne", async () => {
    const { getCommunityByHost } = await charger(await serveurLent(0, []), "3000");
    expect(await getCommunityByHost("inconnu.localhost")).toEqual({ status: "unknown" });
  });
});

describe("configuration invalide", () => {
  it.each(["3s", "abc", "0", "100000"])(
    "CONTROL_PLANE_TIMEOUT_MS=%s : on échoue vite, en « error » (jamais « unknown »)",
    async (valeur) => {
      const { getCommunityByHost } = await charger(await serveurLent(0, [LIGNE]), valeur);
      expect(await getCommunityByHost("vdh.localhost")).toEqual({ status: "error" });
    },
  );
});
