import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TIMEOUT_MS,
  SLOW_CALL_MS,
  assertValidTimeout,
  fetchWithTimeout,
  type Fetch,
  type SlowCallLog,
} from "./timeout";

// Ce paquet n'a ni les types du DOM ni ceux de Node : on déclare ici le peu dont les tests ont besoin
const globale = globalThis as unknown as {
  setTimeout(fonction: () => void, ms: number): unknown;
  AbortController: new () => { signal: unknown; abort(raison?: unknown): void };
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

  it("le journal ne contient JAMAIS le chemin, la requête, la clé ni les en-têtes", async () => {
    const entrees: SlowCallLog[] = [];
    const appel = fetchWithTimeout(muet, { timeoutMs: 80, log: (e) => entrees.push(e) });
    await appel("https://projet.supabase.co/rest/v1/persons?select=*&email=eq.paul@exemple.com", {
      headers: { apikey: "CLE-TRES-SECRETE", Authorization: "Bearer JETON-SECRET" },
    }).catch(() => {});
    const ligne = JSON.stringify(entrees);
    expect(ligne).toContain("projet.supabase.co");
    for (const interdit of [
      "persons",
      "paul@exemple.com",
      "CLE-TRES-SECRETE",
      "JETON-SECRET",
      "select=",
      "/rest/v1",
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
