import { qrToken, qrWindow, verifyEntryCookie } from "@kairo/core";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V03-01 · L'entrée par le QR : jeton vérifié avant tout, même réponse pour un lien faux ou trop vieux, cookie d'entrée
// signé et HttpOnly, fermé sans clé. Et l'action qui dessine le QR (slug venu de la base).
const { getCurrentCommunity, getActiveChurchAuthority, getServerSupabase, headers } = vi.hoisted(
  () => ({
    getCurrentCommunity: vi.fn(),
    getActiveChurchAuthority: vi.fn(),
    getServerSupabase: vi.fn(),
    headers: vi.fn(),
  }),
);
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/auth", () => ({ getActiveChurchAuthority }));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("next/headers", () => ({ headers }));

import { qrDeLEntree } from "../app/admin/(espace)/qr/actions";
import { GET } from "../app/c/[churchSlug]/route";

const SECRET = "un-secret-de-test-de-plus-de-32-caracteres";
const VDH = "0a000000-0000-4000-8000-000000000001";
const SCOPE = { community: VDH, slug: "saint-hyacinthe" };
const rpc = vi.fn();

function scan(slug: string, jeton: string | null) {
  const adresse = new URL(`http://vdh.localhost:3000/c/${slug}`);
  if (jeton !== null) adresse.searchParams.set("t", jeton);
  return GET(new NextRequest(adresse, { headers: { host: "vdh.localhost:3000" } }), {
    params: Promise.resolve({ churchSlug: slug }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("QR_SIGNING_SECRET", SECRET);
  getCurrentCommunity.mockResolvedValue({ id: VDH, name: "Vases d'honneur" });
  getActiveChurchAuthority.mockResolvedValue({
    eglise: { id: "0c000000-0000-4000-8000-000000000001" },
  });
  getServerSupabase.mockResolvedValue({ rpc });
  headers.mockResolvedValue(new Headers({ host: "vdh.localhost:3000" }));
  rpc.mockResolvedValue({ data: "saint-hyacinthe", error: null });
});

describe("GET /c/[churchSlug]", () => {
  it("un jeton valable : cookie d'entrée signé, HttpOnly, 20 minutes, puis /entree", async () => {
    const reponse = await scan(
      "saint-hyacinthe",
      await qrToken(SECRET, SCOPE, qrWindow(Date.now())),
    );
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get("location")).toBe("/entree");
    const cookie = reponse.cookies.get("kairo-entree");
    expect(cookie).toMatchObject({ httpOnly: true, path: "/", sameSite: "lax", maxAge: 1200 });
    expect(await verifyEntryCookie(SECRET, cookie?.value, Date.now())).toEqual(SCOPE);
  });

  it.each([
    ["un QR de plus d'une minute", "saint-hyacinthe", -3],
    ["le jeton d'une autre église", "montreal", 0],
  ])("%s : « scannez le code », sans cookie", async (_cas, slug, decalage) => {
    const jeton = await qrToken(SECRET, SCOPE, qrWindow(Date.now()) + decalage);
    const reponse = await scan(slug, jeton);
    expect(reponse.headers.get("location")).toBe("/entree?raison=scan");
    expect(reponse.cookies.get("kairo-entree")).toBeUndefined();
  });

  it.each([
    ["sans jeton", "saint-hyacinthe", null],
    ["une adresse trafiquée", "../admin", "x"],
  ])("%s : la même réponse", async (_cas, slug, jeton) => {
    expect((await scan(slug, jeton)).headers.get("location")).toBe("/entree?raison=scan");
  });

  it("sans clé configurée : fermé (« indisponible »)", async () => {
    vi.stubEnv("QR_SIGNING_SECRET", "");
    expect((await scan("saint-hyacinthe", "x")).headers.get("location")).toBe(
      "/entree?raison=indisponible",
    );
  });
});

describe("qrDeLEntree", () => {
  it("une image SVG, et le délai jusqu'au prochain changement (30 s au plus)", async () => {
    const qr = await qrDeLEntree();
    expect(qr.etat).toBe("pret");
    if (qr.etat !== "pret") return;
    expect(qr.image).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(qr.prochainDansMs).toBeGreaterThan(0);
    expect(qr.prochainDansMs).toBeLessThanOrEqual(30_000);
    expect(rpc).toHaveBeenCalledWith("church_entry_slug", {
      p_church: "0c000000-0000-4000-8000-000000000001",
    });
  });

  it("la base refuse (pas accueil, pasteur ni super admin) : « refuse », aucune image", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await qrDeLEntree()).toEqual({ etat: "refuse" });
  });

  it("sans clé : « indisponible »", async () => {
    vi.stubEnv("QR_SIGNING_SECRET", "");
    expect(await qrDeLEntree()).toEqual({ etat: "indisponible" });
  });
});

it("un QR de culte retient le culte et l'heure du scan sans écrire en base", async () => {
  const service = "ed000000-0000-4000-8000-000000000003";
  const token = await qrToken(SECRET, { ...SCOPE, service }, qrWindow(Date.now()));
  const url = `http://vdh.localhost:3000/c/${SCOPE.slug}?t=${token}&service=${service}`;
  const result = await GET(new NextRequest(url, { headers: { host: "vdh.localhost:3000" } }), {
    params: Promise.resolve({ churchSlug: SCOPE.slug }),
  });
  expect(result.headers.get("location")).toBe("/entree");
  expect(
    await verifyEntryCookie(SECRET, result.cookies.get("kairo-entree")?.value, Date.now()),
  ).toMatchObject({ ...SCOPE, service });
  expect(getServerSupabase).not.toHaveBeenCalled();
});
it("refuse un culte invalide sans consulter la base", async () => {
  const result = await GET(
    new NextRequest(`http://vdh.localhost:3000/c/${SCOPE.slug}?service=faux&t=faux`, {
      headers: { host: "vdh.localhost:3000" },
    }),
    { params: Promise.resolve({ churchSlug: SCOPE.slug }) },
  );
  expect(result.headers.get("location")).toBe("/entree?raison=scan");
  expect(getServerSupabase).not.toHaveBeenCalled();
});
it("un identifiant de culte invalide est refusé avant le dessin du QR", async () => {
  expect(await qrDeLEntree("faux")).toEqual({ etat: "refuse" });
  expect(rpc).not.toHaveBeenCalled();
});
