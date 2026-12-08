import type { Community } from "@kairo/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { routeByHost, headers } = vi.hoisted(() => ({ routeByHost: vi.fn(), headers: vi.fn() }));
vi.mock("@kairo/core", () => ({ routeByHost }));
vi.mock("next/headers", () => ({ headers }));

import { getCurrentCommunity } from "../lib/community";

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

beforeEach(() => {
  routeByHost.mockReset();
  headers.mockReset();
  headers.mockResolvedValue(
    new Headers({ host: "vdh.localhost:3000", "x-forwarded-host": "autre.example.com" }),
  );
});

describe("getCurrentCommunity", () => {
  it("renvoie la communauté d'une adresse connue", async () => {
    routeByHost.mockResolvedValue({ kind: "serve", community: COMMUNAUTE });
    expect(await getCurrentCommunity()).toEqual(COMMUNAUTE);
  });

  it("lit l'en-tête host, JAMAIS x-forwarded-host, et transmet l'environnement (repli local)", async () => {
    routeByHost.mockResolvedValue({ kind: "unknown" });
    await getCurrentCommunity();
    expect(routeByHost.mock.calls[0]?.[0]).toBe("vdh.localhost:3000");
    expect(routeByHost.mock.calls[0]?.[1]).toBe(process.env);
  });

  it("adresse inconnue : null (page neutre, aucun thème)", async () => {
    routeByHost.mockResolvedValue({ kind: "unknown" });
    expect(await getCurrentCommunity()).toBeNull();
  });

  it("panne : null aussi (le proxy a déjà répondu 503)", async () => {
    routeByHost.mockResolvedValue({ kind: "unavailable" });
    expect(await getCurrentCommunity()).toBeNull();
  });
});
