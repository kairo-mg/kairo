import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// La validation du jeton est simulée ici pour isoler la route : redirection et protection des cookies.
// L'expiration, l'usage unique et l'isolation entre communautés sont exercés dans les tests SQL.
const { getCurrentCommunity, readMemberInvitation, getQrSecret } = vi.hoisted(() => ({
  getCurrentCommunity: vi.fn(),
  readMemberInvitation: vi.fn(),
  getQrSecret: vi.fn(),
}));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/member-invitations", () => ({
  readMemberInvitation,
  MEMBER_INVITATION_COOKIE: "kairo-invitation-fidele",
}));
vi.mock("../lib/qr", () => ({ getQrSecret, COOKIE_ENTREE: "kairo-entree" }));
import { GET } from "../app/invitation/route";
beforeEach(() => {
  vi.clearAllMocks();
  getCurrentCommunity.mockResolvedValue({ id: "community", cell: "ca-central" });
  getQrSecret.mockReturnValue("secret-local-de-test-01234567890123456789");
  readMemberInvitation.mockResolvedValue({ slug: "saint-hyacinthe", email: "fictif@test.local" });
});
it("un lien valide pose des cookies HttpOnly et retire le jeton de l'adresse", async () => {
  const response = await GET(
    new NextRequest("http://vdh.localhost:3000/invitation?jeton=valide", {
      headers: { host: "vdh.localhost:3000" },
    }),
  );
  expect(response.headers.get("location")).toBe("/inscription");
  expect(response.cookies.get("kairo-entree")?.httpOnly).toBe(true);
  expect(response.cookies.get("kairo-invitation-fidele")?.httpOnly).toBe(true);
  expect(response.headers.get("cache-control")).toBe("no-store");
});
it("expiré, utilisé ou faux : même refus sans cookie", async () => {
  readMemberInvitation.mockResolvedValue(null);
  const response = await GET(new NextRequest("http://vdh.localhost:3000/invitation?jeton=faux"));
  expect(response.headers.get("location")).toBe("/entree?raison=scan");
  expect(response.cookies.getAll()).toHaveLength(0);
});
