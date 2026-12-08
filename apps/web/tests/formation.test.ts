import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V07-12 · Le mode formation côté serveur :
//   - « Ouvrir le mode formation » (/admin/mode-formation) : contrôle de l'origine, accès complet, la base décide
//     (open_training_church), puis l'église de formation devient l'église active ;
//   - le sélecteur annonce le changement d'espace (?espace=formation | reelle) ;
//   - ajouter un membre à l'équipe de formation : Zod d'abord, seulement depuis l'église de formation active.
const mocks = vi.hoisted(() => ({
  verifierAccesAdmin: vi.fn(),
  getAdminChurches: vi.fn(),
  getActiveChurch: vi.fn(),
  getServerSupabase: vi.fn(),
  getCurrentCommunity: vi.fn(),
}));
vi.mock("../lib/admin/acces", () => ({ verifierAccesAdmin: mocks.verifierAccesAdmin }));
vi.mock("../lib/auth", () => ({
  getAdminChurches: mocks.getAdminChurches,
  getActiveChurch: mocks.getActiveChurch,
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase: mocks.getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity: mocks.getCurrentCommunity }));

import { POST as changerEglise } from "../app/admin/eglise-active/route";
import { POST as ouvrirFormation } from "../app/admin/mode-formation/route";
import { ajouterMembreFormation } from "../app/admin/(espace)/parametres/actions";

const REELLE = {
  id: "0c000000-0000-4000-8000-000000000001",
  name: "Vases d'honneur Saint-Hyacinthe",
  timezone: "America/Toronto",
  isSuperAdmin: true,
  isTraining: false,
};
const FORMATION = {
  id: "0c000000-0000-4000-8000-0000000000f0",
  name: "Mode formation",
  timezone: "America/Toronto",
  isSuperAdmin: true,
  isTraining: true,
};
const PERSONNE = "ad000000-0000-4000-8000-000000000009";
const rpc = vi.fn();
const PRET = { etat: "pret" } as const;

function requete(
  chemin: string,
  champs: Record<string, string> = {},
  origin = "http://vdh.localhost:3000",
) {
  const corps = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) corps.set(cle, valeur);
  return new NextRequest(`http://vdh.localhost:3000${chemin}`, {
    method: "POST",
    headers: new Headers({ host: "vdh.localhost:3000", origin }),
    body: corps,
  });
}
function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  mocks.verifierAccesAdmin.mockResolvedValue({ ok: true });
  mocks.getAdminChurches.mockResolvedValue([REELLE, FORMATION]);
  mocks.getActiveChurch.mockResolvedValue(FORMATION);
  mocks.getServerSupabase.mockResolvedValue({ rpc });
  mocks.getCurrentCommunity.mockResolvedValue({ id: "0a000000-0000-4000-8000-000000000001" });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("ouvrir le mode formation", () => {
  it("la base ouvre l'église de formation : elle devient l'église active, annonce au tableau de bord", async () => {
    rpc.mockResolvedValue({ data: FORMATION.id, error: null });
    const reponse = await ouvrirFormation(requete("/admin/mode-formation"));
    expect(rpc).toHaveBeenCalledWith("open_training_church", {
      p_community: "0a000000-0000-4000-8000-000000000001",
    });
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get("location")).toBe("/admin?espace=formation");
    expect(reponse.cookies.get("kairo-eglise-active")?.value).toBe(FORMATION.id);
  });

  it("refus de la base (pas super admin) : retour aux paramètres, aucun cookie", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    const reponse = await ouvrirFormation(requete("/admin/mode-formation"));
    expect(reponse.headers.get("location")).toBe("/admin/parametres?formation=refus");
    expect(reponse.cookies.get("kairo-eglise-active")).toBeUndefined();
  });

  it("depuis un autre site : 403, la base n'est pas appelée", async () => {
    const reponse = await ouvrirFormation(
      requete("/admin/mode-formation", {}, "https://pirate.example"),
    );
    expect(reponse.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sans accès complet : vers la connexion", async () => {
    mocks.verifierAccesAdmin.mockResolvedValue({ ok: false, raison: "aal1" });
    const reponse = await ouvrirFormation(requete("/admin/mode-formation"));
    expect(reponse.headers.get("location")).toBe("/admin/connexion");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("changer d'espace par le sélecteur", () => {
  it("vers la formation : annonce « formation »", async () => {
    const reponse = await changerEglise(requete("/admin/eglise-active", { eglise: FORMATION.id }));
    expect(reponse.headers.get("location")).toBe("/admin?espace=formation");
  });
  it("retour à l'église réelle : annonce « reelle »", async () => {
    const reponse = await changerEglise(requete("/admin/eglise-active", { eglise: REELLE.id }));
    expect(reponse.headers.get("location")).toBe("/admin?espace=reelle");
  });
});

describe("ajouter un membre à l'équipe de formation", () => {
  it("depuis l'église de formation active : la base ajoute", async () => {
    expect(
      await ajouterMembreFormation(PRET, formulaire({ personne: PERSONNE, role: "welcome" })),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("add_training_member", {
      p_church: FORMATION.id,
      p_person: PERSONNE,
      p_role: "welcome",
    });
  });

  it("un rôle de tribu : « formulaire », la base n'est pas appelée", async () => {
    expect(
      await ajouterMembreFormation(PRET, formulaire({ personne: PERSONNE, role: "tribe_leader" })),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("depuis l'église réelle : refusé avant la base", async () => {
    mocks.getActiveChurch.mockResolvedValue(REELLE);
    expect(
      await ajouterMembreFormation(PRET, formulaire({ personne: PERSONNE, role: "pastor" })),
    ).toEqual({ etat: "erreur", erreur: "refus" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refus de la base : « refus »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(
      await ajouterMembreFormation(PRET, formulaire({ personne: PERSONNE, role: "pastor" })),
    ).toEqual({ etat: "erreur", erreur: "refus" });
  });
});
