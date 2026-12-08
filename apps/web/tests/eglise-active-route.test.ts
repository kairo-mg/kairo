import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-13 · Changer d'église active : contrôle de l'origine (CSRF), accès complet exigé, église administrée seulement,
// cookie HttpOnly limité à /admin, redirection relative vers le tableau de bord.
const { verifierAccesAdmin, getAdminChurches } = vi.hoisted(() => ({
  verifierAccesAdmin: vi.fn(),
  getAdminChurches: vi.fn(),
}));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin }));
vi.mock("../lib/auth", () => ({ getAdminChurches }));

import { POST } from "../app/admin/eglise-active/route";

const MONTREAL = {
  id: "0c000000-0000-4000-8000-000000000003",
  name: "Vases d'honneur Montréal",
  timezone: "America/Toronto",
  isSuperAdmin: true,
};
const SAINT_HYACINTHE = {
  id: "0c000000-0000-4000-8000-000000000001",
  name: "Vases d'honneur Saint-Hyacinthe",
  timezone: "America/Toronto",
  isSuperAdmin: false,
};

function requete(eglise: string, origin: string | null = "http://vdh.localhost:3000") {
  const corps = new FormData();
  corps.set("eglise", eglise);
  const entetes = new Headers({ host: "vdh.localhost:3000" });
  if (origin !== null) entetes.set("origin", origin);
  return new NextRequest("http://vdh.localhost:3000/admin/eglise-active", {
    method: "POST",
    headers: entetes,
    body: corps,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  verifierAccesAdmin.mockResolvedValue({ ok: true });
  getAdminChurches.mockResolvedValue([MONTREAL, SAINT_HYACINTHE]);
});

describe("POST /admin/eglise-active", () => {
  it("une église administrée : cookie HttpOnly limité à /admin, retour au tableau de bord", async () => {
    const reponse = await POST(requete(SAINT_HYACINTHE.id));
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get("location")).toBe("/admin");
    const cookie = reponse.cookies.get("kairo-eglise-active");
    expect(cookie?.value).toBe(SAINT_HYACINTHE.id);
    expect(cookie).toMatchObject({ httpOnly: true, path: "/admin", sameSite: "lax" });
    // En local (http), pas de « Secure » ; il est posé dès que l'adresse est en https
    expect(cookie?.secure).toBe(false);
  });

  it.each([
    ["sans en-tête Origin", null],
    ["depuis un autre site", "https://pirate.example"],
  ])("%s : refusé (403), aucun cookie", async (_cas, origine) => {
    const reponse = await POST(requete(SAINT_HYACINTHE.id, origine));
    expect(reponse.status).toBe(403);
    expect(reponse.cookies.get("kairo-eglise-active")).toBeUndefined();
  });

  it("sans accès complet (pas connecté, aal1…) : vers la connexion, aucun cookie", async () => {
    verifierAccesAdmin.mockResolvedValue({ ok: false, raison: "aal1" });
    const reponse = await POST(requete(SAINT_HYACINTHE.id));
    expect(reponse.headers.get("location")).toBe("/admin/connexion");
    expect(reponse.cookies.get("kairo-eglise-active")).toBeUndefined();
    expect(getAdminChurches).not.toHaveBeenCalled();
  });

  it.each([
    ["une église que la personne n'administre pas", "0c000000-0000-4000-8000-000000000002"],
    ["une valeur qui n'est pas un identifiant", "../../etc"],
  ])("%s : rien ne change", async (_cas, valeur) => {
    const reponse = await POST(requete(valeur));
    expect(reponse.headers.get("location")).toBe("/admin");
    expect(reponse.cookies.get("kairo-eglise-active")).toBeUndefined();
  });
});
