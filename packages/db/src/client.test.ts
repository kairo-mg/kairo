import { describe, expect, it } from "vitest";
import { createDbClient } from "./client";
import type { Fetch, SlowCallLog } from "./timeout";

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

// Un faux « fetch » qui répond tout de suite, comme PostgREST : une liste JSON vide
const vide: Fetch = async () =>
  ({
    status: 200,
    ok: true,
    statusText: "OK",
    headers: { get: () => "application/json" },
    text: async () => "[]",
    json: async () => [],
  }) as never;

describe("createDbClient : délai maximal", () => {
  it("une base muette devient une ERREUR retournée (TimeoutError), pas une attente infinie ni une exception", async () => {
    const entrees: SlowCallLog[] = [];
    const client = createDbClient("http://127.0.0.1:54321", "cle", {
      timeoutMs: 120,
      fetch: muet,
      log: (e) => entrees.push(e),
    });
    const debut = Date.now();
    const { data, error } = await client.rpc("get_community_theme", { p_host: "vdh.localhost" });
    expect(Date.now() - debut).toBeLessThan(1500);
    expect(data).toBeNull();
    expect(error?.message).toContain("TimeoutError");
    expect(entrees[0]).toMatchObject({ hote: "127.0.0.1:54321", issue: "timeout", delai_ms: 120 });
  });

  it("une base qui répond vite fonctionne normalement, avec le délai par défaut", async () => {
    const entrees: SlowCallLog[] = [];
    const client = createDbClient("http://127.0.0.1:54321", "cle", {
      fetch: vide,
      log: (e) => entrees.push(e),
    });
    const { data, error } = await client.rpc("get_community_theme", { p_host: "vdh.localhost" });
    expect(error).toBeNull();
    expect(data).toEqual([]);
    expect(entrees).toEqual([]);
  });

  it.each([0, -1, 1.5, Number.NaN])("refuse un délai de %s dès la création", (delai) => {
    expect(() => createDbClient("http://127.0.0.1:54321", "cle", { timeoutMs: delai })).toThrow();
  });
});
