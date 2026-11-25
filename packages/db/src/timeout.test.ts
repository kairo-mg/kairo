import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TIMEOUT_MS,
  SLOW_CALL_MS,
  assertValidTimeout,
  fetchWithTimeout,
  slowCallThreshold,
  type Fetch,
  type InvalidThresholdLog,
  type SlowCallLog,
} from "./timeout";

// Ce paquet n'a ni les types du DOM ni ceux de Node : on déclare ici le peu dont les tests ont besoin
const globale = globalThis as unknown as {
  setTimeout(fonction: () => void, ms: number): unknown;
  AbortController: new () => { signal: unknown; abort(raison?: unknown): void };
  console: { warn(...arguments_: unknown[]): void };
};
const setTimeout = globale.setTimeout;
const AbortController = globale.AbortController;

// Un faux « fetch » qui ne répond jamais, mais qui obéit à l'annulation (comme le vrai)
const muet: Fetch = (_entree, init) =>
  new Promise((_resolve, reject) => {
    const signal = init?.signal as {
      aborted: boolean;
      reason?: unknown;
      addEventListener(t: string, f: () => void): void;
    };
    if (signal.aborted) return reject(signal.reason);
    signal.addEventListener("abort", () => reject(signal.reason));
  });

// Un faux « fetch » qui répond après un certain temps (en temps simulé)
const repondApres =
  (ms: number, statut = 200): Fetch =>
  () =>
    new Promise((resolve) => setTimeout(() => resolve({ status: statut }), ms));

describe("constantes", () => {
  it("le délai par défaut est de 3 s, et un appel est « lent » au-delà de 1 s", () => {
    expect(DEFAULT_TIMEOUT_MS).toBe(3000);
    expect(SLOW_CALL_MS).toBe(1000);
  });
});

describe("assertValidTimeout", () => {
  it.each([1, 500, 3000, 30000])("accepte %s", (ms) => {
    expect(() => assertValidTimeout(ms)).not.toThrow();
  });

  it.each([0, -1, -3000, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("refuse %s", (ms) => {
    expect(() => assertValidTimeout(ms)).toThrow();
  });
});

describe("fetchWithTimeout : appel normal", () => {
  it("transmet l'adresse, la méthode, les en-têtes et le corps, et rend la réponse telle quelle", async () => {
    const base = vi.fn<Fetch>(async () => ({ status: 200 }));
    const appel = fetchWithTimeout(base, { timeoutMs: 3000, log: () => {} });
    const reponse = await appel("http://127.0.0.1:54321/rest/v1/rpc/x", {
      method: "POST",
      headers: { apikey: "cle" },
      body: '{"p_host":"vdh.localhost"}',
    });
    expect(reponse.status).toBe(200);
    const [entree, init] = base.mock.calls[0] ?? [];
    expect(entree).toBe("http://127.0.0.1:54321/rest/v1/rpc/x");
    expect(init).toMatchObject({
      method: "POST",
      headers: { apikey: "cle" },
      body: '{"p_host":"vdh.localhost"}',
    });
    expect(init?.signal).toBeDefined(); // le signal de délai est ajouté
  });

  it("ne modifie pas l'objet d'options de l'appelant", async () => {
    const init = { method: "GET" };
    const appel = fetchWithTimeout(async () => ({ status: 200 }), {
      timeoutMs: 3000,
      log: () => {},
    });
    await appel("http://exemple.test/", init);
    expect(init).toEqual({ method: "GET" });
  });

  it("un appel rapide ne laisse aucune trace dans le journal", async () => {
    const log = vi.fn();
    await fetchWithTimeout(async () => ({ status: 200 }), { timeoutMs: 3000, log })(
      "http://exemple.test/",
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("refuse un délai invalide dès la création", () => {
    expect(() => fetchWithTimeout(async () => ({ status: 200 }), { timeoutMs: 0 })).toThrow();
  });
});

describe("fetchWithTimeout : délai dépassé", () => {
  it("abandonne un appel muet au bout du délai, avec une erreur TimeoutError", async () => {
    const log = vi.fn();
    const debut = Date.now();
    const appel = fetchWithTimeout(muet, { timeoutMs: 150, log });
    await expect(
      appel("http://127.0.0.1:54321/rest/v1/rpc/get_community_theme"),
    ).rejects.toMatchObject({ name: "TimeoutError" });
    const duree = Date.now() - debut;
    expect(duree).toBeGreaterThanOrEqual(140);
    expect(duree).toBeLessThan(1000);
  });

  it("journalise l'expiration : hôte, durée, issue, délai", async () => {
    const entrees: SlowCallLog[] = [];
    const appel = fetchWithTimeout(muet, { timeoutMs: 100, log: (e) => entrees.push(e) });
    await appel("http://127.0.0.1:54321/rest/v1/rpc/get_community_theme").catch(() => {});
    expect(entrees).toHaveLength(1);
    expect(entrees[0]).toMatchObject({
      evenement: "supabase.appel_lent",
      hote: "127.0.0.1:54321",
      issue: "timeout",
      statut: null,
      delai_ms: 100,
    });
    expect(entrees[0]?.duree_ms).toBeGreaterThanOrEqual(90);
  });

  it("le journal contient le chemin, mais JAMAIS la requête, le courriel, la clé ni les en-têtes", async () => {
    const entrees: SlowCallLog[] = [];
    const appel = fetchWithTimeout(muet, { timeoutMs: 80, log: (e) => entrees.push(e) });
    await appel("https://projet.supabase.co/rest/v1/persons?select=*&email=eq.paul@exemple.com", {
      headers: { apikey: "CLE-TRES-SECRETE", Authorization: "Bearer JETON-SECRET" },
    }).catch(() => {});
    expect(entrees[0]).toMatchObject({ hote: "projet.supabase.co", chemin: "/rest/v1/persons" });
    const ligne = JSON.stringify(entrees);
    for (const interdit of [
      "paul@exemple.com",
      "CLE-TRES-SECRETE",
      "JETON-SECRET",
      "select=",
      "email",
      "?",
    ]) {
      expect(ligne).not.toContain(interdit);
    }
  });

  it("un appel qui répond avant le délai n'est pas coupé", async () => {
    const appel = fetchWithTimeout(repondApres(60), { timeoutMs: 400, log: () => {} });
    await expect(appel("http://exemple.test/")).resolves.toMatchObject({ status: 200 });
  });
});

describe("fetchWithTimeout : annulation de l'appelant", () => {
  it("l'annulation de l'appelant gagne si elle arrive avant le délai, et l'issue est « aborted »", async () => {
    const entrees: SlowCallLog[] = [];
    const appel = fetchWithTimeout(muet, {
      timeoutMs: 5000,
      log: (e) => entrees.push(e),
      slowMs: 0,
    });
    const controleur = new AbortController();
    const promesse = appel("http://exemple.test/", { signal: controleur.signal });
    setTimeout(() => controleur.abort(new Error("annulé par l'appelant")), 30);
    await expect(promesse).rejects.toThrow("annulé par l'appelant");
    expect(entrees[0]?.issue).toBe("aborted");
  });

  it("une annulation déjà demandée avant l'appel est respectée", async () => {
    const controleur = new AbortController();
    controleur.abort(new Error("déjà annulé"));
    const appel = fetchWithTimeout(muet, { timeoutMs: 5000, log: () => {} });
    await expect(appel("http://exemple.test/", { signal: controleur.signal })).rejects.toThrow(
      "déjà annulé",
    );
  });
});

describe("fetchWithTimeout : appels lents mais qui aboutissent", () => {
  it("journalise un appel de plus d'une seconde, avec l'issue « ok » et le statut", async () => {
    const entrees: SlowCallLog[] = [];
    let maintenant = 0;
    const base: Fetch = async () => {
      maintenant += 1200; // l'appel a duré 1,2 s
      return { status: 200 };
    };
    await fetchWithTimeout(base, {
      timeoutMs: 3000,
      log: (e) => entrees.push(e),
      now: () => maintenant,
    })("http://127.0.0.1:54321/x");
    expect(entrees).toEqual([
      {
        evenement: "supabase.appel_lent",
        hote: "127.0.0.1:54321",
        chemin: "/x",
        methode: null,
        duree_ms: 1200,
        issue: "ok",
        statut: 200,
        delai_ms: 3000,
      },
    ]);
  });

  it("ne journalise pas un appel de 999 ms, journalise un appel de 1000 ms", async () => {
    const entrees: SlowCallLog[] = [];
    let maintenant = 0;
    const duree =
      (ms: number): Fetch =>
      async () => {
        maintenant += ms;
        return { status: 200 };
      };
    await fetchWithTimeout(duree(999), {
      timeoutMs: 3000,
      log: (e) => entrees.push(e),
      now: () => maintenant,
    })("http://exemple.test/");
    expect(entrees).toHaveLength(0);
    await fetchWithTimeout(duree(1000), {
      timeoutMs: 3000,
      log: (e) => entrees.push(e),
      now: () => maintenant,
    })("http://exemple.test/");
    expect(entrees).toHaveLength(1);
  });

  it("journalise une erreur réseau lente avec l'issue « error »", async () => {
    const entrees: SlowCallLog[] = [];
    let maintenant = 0;
    const base: Fetch = async () => {
      maintenant += 2000;
      throw new Error("connexion refusée");
    };
    await fetchWithTimeout(base, {
      timeoutMs: 3000,
      log: (e) => entrees.push(e),
      now: () => maintenant,
    })("http://exemple.test/").catch(() => {});
    expect(entrees[0]?.issue).toBe("error");
  });

  it("l'erreur d'origine est relancée telle quelle (aucune nouvelle tentative, aucune erreur avalée)", async () => {
    const base = vi.fn<Fetch>(async () => {
      throw new Error("connexion refusée");
    });
    await expect(
      fetchWithTimeout(base, { timeoutMs: 3000, log: () => {} })("http://exemple.test/"),
    ).rejects.toThrow("connexion refusée");
    expect(base).toHaveBeenCalledTimes(1);
  });

  it("AUCUNE nouvelle tentative après une expiration : le vrai appel n'est fait qu'une fois", async () => {
    const base = vi.fn<Fetch>(muet);
    await fetchWithTimeout(base, { timeoutMs: 60, log: () => {} })("http://exemple.test/").catch(
      () => {},
    );
    await new Promise<void>((resolve) => setTimeout(() => resolve(), 150)); // on laisse le temps à une éventuelle reprise
    expect(base).toHaveBeenCalledTimes(1);
  });
});

// Un faux « fetch » qui avance une horloge simulée de « ms » à chaque appel
function horloge() {
  let maintenant = 0;
  return {
    now: () => maintenant,
    duree:
      (ms: number): Fetch =>
      async () => {
        maintenant += ms;
        return { status: 200 };
      },
  };
}

describe("fetchWithTimeout : chemin et méthode journalisés", () => {
  async function cheminJournalise(adresse: unknown, init?: Record<string, unknown>) {
    const entrees: SlowCallLog[] = [];
    const { now, duree } = horloge();
    await fetchWithTimeout(duree(5), {
      timeoutMs: 3000,
      slowMs: 0,
      log: (e) => entrees.push(e),
      now,
    })(adresse, init);
    return entrees[0];
  }

  it("garde le chemin et la méthode, sans hôte, chaîne de requête ni fragment", async () => {
    const entree = await cheminJournalise(
      "https://projet.supabase.co/rest/v1/rpc/my_streak?p_person=eq.123#fragment",
      { method: "post" },
    );
    expect(entree).toMatchObject({
      hote: "projet.supabase.co",
      chemin: "/rest/v1/rpc/my_streak",
      methode: "POST",
    });
    const ligne = JSON.stringify(entree);
    for (const interdit of ["p_person", "123", "fragment", "#", "?", "https://"]) {
      expect(ligne).not.toContain(interdit);
    }
  });

  it("lit l'adresse et la méthode d'un objet requête", async () => {
    const entree = await cheminJournalise({
      url: "http://127.0.0.1:54321/auth/v1/user",
      method: "GET",
    });
    expect(entree).toMatchObject({ chemin: "/auth/v1/user", methode: "GET" });
  });

  it.each([
    [
      "http://h.test/storage/v1/object/public/branding/0a000000-0000-4000-8000-000000000001/logo.png",
      // Le nom du fichier, dernier segment sous /storage/v1/object/, est toujours masqué
      "/storage/v1/object/public/branding/:id/:id",
    ],
    [
      "http://h.test/storage/v1/object/avatars/0A000000-0000-4000-8000-00000000000A.jpg",
      "/storage/v1/object/avatars/:id",
    ],
    ["http://h.test/rest/v1/items/42", "/rest/v1/items/:id"],
    ["http://h.test/auth/v1/admin/users/paul@exemple.com", "/auth/v1/admin/users/:id"],
    ["http://h.test/auth/v1/admin/users/paul%40exemple.com", "/auth/v1/admin/users/:id"],
    ["http://h.test/rest/v1/v2table", "/rest/v1/v2table"],
    // Tout segment encodé (« % ») est masqué
    ["http://h.test/rest/v1/rpc/nom%20complet", "/rest/v1/rpc/:id"],
    // Un jeton opaque long : chiffres et lettres mêlés, ou majuscules et minuscules mêlées
    ["http://h.test/auth/v1/verify/abc123def456ghi789jkl0", "/auth/v1/verify/:id"],
    ["http://h.test/auth/v1/verify/AbCdEfGhIjKlMnOpQrStUv", "/auth/v1/verify/:id"],
    ["http://h.test/auth/v1/verify/eyJhbGciOiJIUzI1NiIsInR5cCI6", "/auth/v1/verify/:id"],
    // Un nom SQL long (minuscules et « _ ») reste lisible
    [
      "http://h.test/rest/v1/rpc/my_account_deletion_blockers",
      "/rest/v1/rpc/my_account_deletion_blockers",
    ],
    // Le nom d'un fichier Storage est masqué, quel qu'il soit
    [
      "http://h.test/storage/v1/object/public/branding/logo.png",
      "/storage/v1/object/public/branding/:id",
    ],
    ["http://h.test/storage/v1/object/avatars/photo-grace.jpg", "/storage/v1/object/avatars/:id"],
  ])("masque les segments d'identifiant : %s", async (adresse, attendu) => {
    const entree = await cheminJournalise(adresse);
    expect(entree?.chemin).toBe(attendu);
    expect(JSON.stringify(entree)).not.toMatch(/paul|0a000000|42/i);
  });

  // De vrais noms longs de l'application (tables et fonctions de la base, appelées par .from() et .rpc()) : aucun
  // ne doit ressembler à un jeton, sinon le journal ne dirait plus quel appel est lent.
  it.each([
    "/rest/v1/notification_preferences",
    "/rest/v1/attendance_sync_receipts",
    "/rest/v1/rpc/my_account_deletion_blockers",
    "/rest/v1/rpc/get_community_theme",
    "/rest/v1/rpc/register_newcomer_with_attendance",
    "/rest/v1/rpc/unsubscribe_email_announcements",
    "/rest/v1/rpc/lockout_notification_recipients",
    "/rest/v1/rpc/delete_person_loi25",
  ])("garde lisible le vrai nom long %s", async (chemin) => {
    const entree = await cheminJournalise(`http://h.test${chemin}`);
    expect(entree?.chemin).toBe(chemin);
  });

  it("le chemin de base de Storage, sans nom de fichier, n'est pas masqué", async () => {
    const entree = await cheminJournalise("http://h.test/storage/v1/object/");
    expect(entree?.chemin).toBe("/storage/v1/object/");
  });

  it("une adresse illisible donne un chemin « inconnu », sans planter, et une méthode inconnue donne null", async () => {
    const entree = await cheminJournalise("pas une adresse", { method: "G E T" });
    expect(entree).toMatchObject({ hote: "inconnu", chemin: "inconnu", methode: null });
  });

  it("la durée est un nombre entier de millisecondes", async () => {
    const entrees: SlowCallLog[] = [];
    let maintenant = 0;
    await fetchWithTimeout(
      async () => {
        maintenant += 1234.6;
        return { status: 200 };
      },
      { timeoutMs: 3000, log: (e) => entrees.push(e), now: () => maintenant },
    )("http://h.test/x");
    expect(entrees[0]?.duree_ms).toBe(1235);
  });
});

describe("slowCallThreshold : SUPABASE_SLOW_CALL_MS", () => {
  it("absente : 1000 ms, sans signalement", () => {
    expect(slowCallThreshold({})).toEqual({ slowMs: 1000, invalide: false });
  });

  it.each([
    ["0", 0],
    ["50", 50],
    ["1000", 1000],
    ["30000", 30000],
  ])("accepte %s", (valeur, attendu) => {
    expect(slowCallThreshold({ SUPABASE_SLOW_CALL_MS: valeur })).toEqual({
      slowMs: attendu,
      invalide: false,
    });
  });

  it.each(["", " ", "abc", "50ms", "-1", "1.5", "30001", "1e3", " 50", "0x10"])(
    "refuse « %s » : 1000 ms, et la valeur est signalée invalide",
    (valeur) => {
      expect(slowCallThreshold({ SUPABASE_SLOW_CALL_MS: valeur })).toEqual({
        slowMs: 1000,
        invalide: true,
      });
    },
  );
});

describe("fetchWithTimeout : seuil réglé par SUPABASE_SLOW_CALL_MS", () => {
  // Un module tout neuf : le signalement d'un seuil invalide n'a lieu qu'une fois par processus (par module chargé)
  async function moduleNeuf() {
    vi.resetModules();
    return import("./timeout");
  }

  it("seuil par défaut (variable absente) : 999 ms n'est pas journalisé, 1000 ms l'est", async () => {
    const { fetchWithTimeout: creer } = await moduleNeuf();
    const entrees: SlowCallLog[] = [];
    const { now, duree } = horloge();
    const options = { timeoutMs: 3000, log: (e: SlowCallLog) => entrees.push(e), now, env: {} };
    await creer(duree(999), options)("http://h.test/x");
    expect(entrees).toHaveLength(0);
    await creer(duree(1000), options)("http://h.test/x");
    expect(entrees).toHaveLength(1);
  });

  it("seuil de 50 ms : 49 ms n'est pas journalisé, 50 ms l'est", async () => {
    const { fetchWithTimeout: creer } = await moduleNeuf();
    const entrees: SlowCallLog[] = [];
    const { now, duree } = horloge();
    const options = {
      timeoutMs: 3000,
      log: (e: SlowCallLog) => entrees.push(e),
      now,
      env: { SUPABASE_SLOW_CALL_MS: "50" },
    };
    await creer(duree(49), options)("http://h.test/x");
    expect(entrees).toHaveLength(0);
    await creer(duree(50), options)("http://h.test/x");
    expect(entrees).toHaveLength(1);
  });

  it("seuil de 0 (mode mesure) : TOUS les appels sont journalisés, même instantanés", async () => {
    const { fetchWithTimeout: creer } = await moduleNeuf();
    const entrees: SlowCallLog[] = [];
    const { now, duree } = horloge();
    const appel = creer(duree(0), {
      timeoutMs: 3000,
      log: (e) => entrees.push(e),
      now,
      env: { SUPABASE_SLOW_CALL_MS: "0" },
    });
    await appel("http://h.test/rest/v1/rpc/a");
    await appel("http://h.test/rest/v1/rpc/b", { method: "POST" });
    expect(entrees.map((e) => [e.chemin, e.methode, e.duree_ms])).toEqual([
      ["/rest/v1/rpc/a", null, 0],
      ["/rest/v1/rpc/b", "POST", 0],
    ]);
  });

  it("une option slowMs explicite l'emporte sur la variable", async () => {
    const { fetchWithTimeout: creer } = await moduleNeuf();
    const entrees: SlowCallLog[] = [];
    const { now, duree } = horloge();
    await creer(duree(10), {
      timeoutMs: 3000,
      slowMs: 5000,
      log: (e) => entrees.push(e),
      now,
      env: { SUPABASE_SLOW_CALL_MS: "0" },
    })("http://h.test/x");
    expect(entrees).toHaveLength(0);
  });

  it("valeur invalide : seuil par défaut, et UN SEUL signalement, même après plusieurs clients et appels", async () => {
    const { fetchWithTimeout: creer } = await moduleNeuf();
    const entrees: SlowCallLog[] = [];
    const signalements: InvalidThresholdLog[] = [];
    const { now, duree } = horloge();
    const options = {
      timeoutMs: 3000,
      log: (e: SlowCallLog) => entrees.push(e),
      warn: (e: InvalidThresholdLog) => signalements.push(e),
      now,
      env: { SUPABASE_SLOW_CALL_MS: "-5" },
    };
    for (let i = 0; i < 3; i += 1) {
      const appel = creer(duree(999), options);
      await appel("http://h.test/x");
      await appel("http://h.test/y");
    }
    expect(entrees).toHaveLength(0); // 999 ms < 1000 ms : le seuil par défaut s'applique
    await creer(duree(1000), options)("http://h.test/x");
    expect(entrees).toHaveLength(1);
    expect(signalements).toEqual([
      { evenement: "supabase.seuil_invalide", variable: "SUPABASE_SLOW_CALL_MS", seuil_ms: 1000 },
    ]);
    expect(JSON.stringify(signalements)).not.toContain("-5"); // le nom de la variable, jamais sa valeur
  });

  it("par défaut, lit process.env et signale par console.warn, une seule fois", async () => {
    const { fetchWithTimeout: creer } = await moduleNeuf();
    vi.stubEnv("SUPABASE_SLOW_CALL_MS", "abc");
    const avertir = vi.spyOn(globale.console, "warn").mockImplementation(() => {});
    try {
      creer(async () => ({ status: 200 }), { timeoutMs: 3000, log: () => {} });
      creer(async () => ({ status: 200 }), { timeoutMs: 3000, log: () => {} });
      expect(avertir).toHaveBeenCalledTimes(1);
      expect(avertir.mock.calls[0]?.[0]).toContain("supabase.seuil_invalide");
    } finally {
      avertir.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});
