import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot P1 · Le branchement du Runtime Cache de Vercel sur la recherche de communauté (lib/cache-partage.ts).
// Le Runtime Cache lui-même est remplacé : on vérifie CE QUE NOUS en faisons (clé non hachée, durée, libellé,
// branchement seulement sur Vercel). Le comportement du cache (fraîcheur, secours, isolation) est testé dans
// packages/core/src/community.test.ts.
const { setSharedCommunityCache, getCache, runtime } = vi.hoisted(() => {
  const runtime = {
    get: vi.fn(async () => null),
    set: vi.fn(async () => undefined),
    delete: vi.fn(async () => undefined),
  };
  return {
    setSharedCommunityCache: vi.fn(),
    getCache: vi.fn<(options?: unknown) => typeof runtime>(() => runtime),
    runtime,
  };
});
vi.mock("@kairo/core", () => ({ setSharedCommunityCache }));
vi.mock("@vercel/functions", () => ({ getCache }));

import { adaptateurRuntimeCache, brancherCachePartage } from "../lib/cache-partage";

beforeEach(() => {
  setSharedCommunityCache.mockReset();
  getCache.mockClear();
  runtime.get.mockClear();
  runtime.set.mockClear();
  runtime.delete.mockClear();
});

describe("brancherCachePartage", () => {
  it("hors de Vercel (local, CI), rien n'est branché", () => {
    expect(brancherCachePartage({})).toBe(false);
    expect(brancherCachePartage({ VERCEL: "0" })).toBe(false);
    expect(setSharedCommunityCache).not.toHaveBeenCalled();
  });

  it("sur Vercel, le cache partagé est branché, toujours le même (le cache en mémoire n'est pas perdu)", () => {
    expect(brancherCachePartage({ VERCEL: "1" })).toBe(true);
    expect(brancherCachePartage({ VERCEL: "1" })).toBe(true);
    expect(setSharedCommunityCache).toHaveBeenCalledTimes(2);
    const [premier] = setSharedCommunityCache.mock.calls[0] ?? [];
    const [second] = setSharedCommunityCache.mock.calls[1] ?? [];
    expect(premier).toBeDefined();
    expect(second).toBe(premier);
  });
});

describe("adaptateurRuntimeCache", () => {
  it("la clé n'est PAS hachée (le hachage par défaut tient sur 32 bits : deux domaines pourraient se confondre)", () => {
    adaptateurRuntimeCache();
    const options = getCache.mock.calls.at(-1)?.[0] as
      { namespace: string; keyHashFunction: (cle: string) => string } | undefined;
    expect(options?.namespace).toBe("kairo");
    expect(options?.keyHashFunction("communaute:v1:vdh.localhost")).toBe(
      "communaute:v1:vdh.localhost",
    );
  });

  it("lit, écrit (durée en secondes, libellé fixe) et supprime par la même clé", async () => {
    const cache = adaptateurRuntimeCache();
    await cache.get("communaute:v1:vdh.localhost");
    await cache.set("communaute:v1:vdh.localhost", { v: 1 }, { ttl: 660 });
    await cache.delete("communaute:v1:vdh.localhost");
    expect(runtime.get).toHaveBeenCalledWith("communaute:v1:vdh.localhost");
    expect(runtime.set).toHaveBeenCalledWith(
      "communaute:v1:vdh.localhost",
      { v: 1 },
      { ttl: 660, name: "communaute" },
    );
    expect(runtime.delete).toHaveBeenCalledWith("communaute:v1:vdh.localhost");
  });
});
