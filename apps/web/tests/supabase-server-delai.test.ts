import type * as Core from "@kairo/core";
import type * as Db from "@kairo/db";
import { DEFAULT_TIMEOUT_MS } from "@kairo/db";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot M · Le délai du client avec session : 3 secondes (le défaut de packages/db) pour les pages, 15 secondes pour les
// seules routes d'export (getServerSupabaseLong). On regarde les options reçues par createSessionClient.
const { createSessionClient, getCurrentCommunity } = vi.hoisted(() => ({
  createSessionClient: vi.fn(),
  getCurrentCommunity: vi.fn(),
}));
vi.mock("@kairo/db", async (original) => ({
  ...(await original<typeof Db>()),
  createSessionClient,
}));
vi.mock("@kairo/core", async (original) => ({
  ...(await original<typeof Core>()),
  getCellConfig: () => ({ url: "http://127.0.0.1:54321", publishableKey: "cle-publique-de-test" }),
}));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
  headers: async () => new Headers({ host: "vdh.localhost:3000", "user-agent": "Navigateur test" }),
}));

import {
  EXPORT_TIMEOUT_MS,
  getServerSupabase,
  getServerSupabaseLong,
} from "../lib/supabase/server";

// Les options (4e argument) du dernier appel à createSessionClient
const options = () => createSessionClient.mock.lastCall?.[3] as Record<string, unknown> | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  createSessionClient.mockReturnValue({ client: true });
  getCurrentCommunity.mockResolvedValue({ cell: "ca-central" });
});

describe("le délai du client Supabase avec session", () => {
  it("les pages : aucun délai passé, donc le défaut de packages/db (3 s)", async () => {
    expect(await getServerSupabase()).toEqual({ client: true });
    expect(options()).not.toHaveProperty("timeoutMs");
    expect(DEFAULT_TIMEOUT_MS).toBe(3000);
    expect(options()).toMatchObject({ secure: false, userAgent: "Navigateur test" });
  });

  it("les exports : 15 secondes, avec les mêmes autres réglages", async () => {
    expect(EXPORT_TIMEOUT_MS).toBe(15000);
    expect(await getServerSupabaseLong()).toEqual({ client: true });
    expect(options()).toMatchObject({
      timeoutMs: 15000,
      secure: false,
      userAgent: "Navigateur test",
    });
  });

  it("sans communauté : null, quel que soit le délai, et aucun client créé", async () => {
    getCurrentCommunity.mockResolvedValue(null);
    expect(await getServerSupabase()).toBeNull();
    expect(await getServerSupabaseLong()).toBeNull();
    expect(createSessionClient).not.toHaveBeenCalled();
  });
});
