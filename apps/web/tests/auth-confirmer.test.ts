import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-07 · Le lien du courriel de connexion : jeton vérifié, fiche dans la communauté, et jamais de redirection
// ailleurs que « / » ou /connexion.
const { getServerSupabase, getCurrentCommunity, findPersonInCommunity } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getCurrentCommunity: vi.fn(),
  findPersonInCommunity: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/auth", () => ({ findPersonInCommunity }));

import { GET } from "../app/auth/confirmer/route";

const JETON = "fd6f2288bb8dfcb807057d11a2a275ef99903eff9fccdfb58d1c0cd3";
const auth = { verifyOtp: vi.fn(), signOut: vi.fn(async () => ({ error: null })) };
const lien = (requete: string) =>
  GET(new NextRequest(`http://vdh.localhost:3000/auth/confirmer${requete}`));

beforeEach(() => {
  vi.clearAllMocks();
  getServerSupabase.mockResolvedValue({ auth });
  getCurrentCommunity.mockResolvedValue({ id: "0a000000-0000-4000-8000-000000000001" });
  auth.verifyOtp.mockResolvedValue({
    data: { user: { id: "ab000000-0000-4000-8000-000000000009" } },
    error: null,
  });
  findPersonInCommunity.mockResolvedValue({
    id: "ad000000-0000-4000-8000-000000000009",
    firstName: "Fidèle",
  });
});

describe("/auth/confirmer", () => {
  it("lien valide et fiche dans la communauté : l'accueil", async () => {
    const reponse = await lien(`?token_hash=${JETON}&type=email`);
    expect(reponse.headers.get("location")).toBe("http://vdh.localhost:3000/");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: JETON, type: "email" });
  });

  it("lien expiré ou déjà utilisé : la connexion, avec « lien »", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { user: null }, error: { code: "otp_expired" } });
    const reponse = await lien(`?token_hash=${JETON}&type=email`);
    expect(reponse.headers.get("location")).toBe("http://vdh.localhost:3000/connexion?erreur=lien");
  });

  it("aucune fiche dans cette communauté : déconnecté, la connexion avec « fiche »", async () => {
    findPersonInCommunity.mockResolvedValue(null);
    const reponse = await lien(`?token_hash=${JETON}&type=email`);
    expect(reponse.headers.get("location")).toBe(
      "http://vdh.localhost:3000/connexion?erreur=fiche",
    );
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it.each([
    ["sans jeton", "?type=email"],
    ["un autre type (invitation)", `?token_hash=${JETON}&type=invite`],
    ["un jeton piégé", "?token_hash=%3Cscript%3E&type=email"],
  ])("%s : refusé sans appeler Supabase", async (_cas, requete) => {
    const reponse = await lien(requete);
    expect(reponse.headers.get("location")).toBe("http://vdh.localhost:3000/connexion?erreur=lien");
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("un paramètre « next » vers un autre site est ignoré : jamais de redirection ailleurs", async () => {
    const reponse = await lien(`?token_hash=${JETON}&type=email&next=https://pirate.example`);
    expect(reponse.headers.get("location")).toBe("http://vdh.localhost:3000/");
  });
});
