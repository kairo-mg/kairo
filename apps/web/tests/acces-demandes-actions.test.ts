import { beforeEach, describe, expect, it, vi } from "vitest";

// V03-11, V03-13 · Les actions des modules, des décisions d'adhésion et des demandes côté fidèle : formulaire validé
// (Zod) AVANT la base, une seule fonction de la base, erreurs traduites.
const { getServerSupabase, getActiveChurch } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getActiveChurch: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/auth", () => ({ getActiveChurch }));

import { basculerModule } from "../app/admin/(espace)/acces/actions";
import { deciderDemande } from "../app/admin/(espace)/demandes/actions";
import { demanderDepartement, quitterDepartement } from "../app/departements/actions";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const DEPT = "df000000-0000-4000-8000-000000000001";
const DEMANDE = "a6000000-0000-4000-8000-000000000009";
const rpc = vi.fn();
const PRET = { etat: "pret" } as const;
function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  getActiveChurch.mockResolvedValue({
    id: EGLISE,
    name: "SH",
    timezone: "America/Toronto",
    isSuperAdmin: true,
  });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("modules", () => {
  it("activer : set_church_module dans l'église ACTIVE", async () => {
    expect(await basculerModule(PRET, formulaire({ key: "birthdays", enabled: "oui" }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("set_church_module", {
      p_church: EGLISE,
      p_key: "birthdays",
      p_enabled: true,
    });
  });
  it("l'interrupteur envoie « non » puis, allumé, « oui » : la dernière valeur compte", async () => {
    const allume = formulaire({ key: "live", enabled: "non" });
    allume.append("enabled", "oui");
    await basculerModule(PRET, allume);
    expect(rpc).toHaveBeenLastCalledWith(
      "set_church_module",
      expect.objectContaining({ p_enabled: true }),
    );
    await basculerModule(PRET, formulaire({ key: "live", enabled: "non" }));
    expect(rpc).toHaveBeenLastCalledWith(
      "set_church_module",
      expect.objectContaining({ p_enabled: false }),
    );
  });
  it("un module inconnu : « formulaire », la base n'est pas appelée", async () => {
    expect(await basculerModule(PRET, formulaire({ key: "boutique", enabled: "oui" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("une dépendance non satisfaite (23514) : « formulaire » ; pas super admin (42501) : « refus »", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23514" } });
    expect(await basculerModule(PRET, formulaire({ key: "presences", enabled: "non" }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    expect(await basculerModule(PRET, formulaire({ key: "live", enabled: "non" }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});

describe("adhésions", () => {
  it("décider : accepter ou refuser, decide_department_request", async () => {
    await deciderDemande(PRET, formulaire({ requestId: DEMANDE, decision: "accepter" }));
    expect(rpc).toHaveBeenCalledWith("decide_department_request", {
      p_request: DEMANDE,
      p_accept: true,
    });
    await deciderDemande(PRET, formulaire({ requestId: DEMANDE, decision: "refuser" }));
    expect(rpc).toHaveBeenLastCalledWith("decide_department_request", {
      p_request: DEMANDE,
      p_accept: false,
    });
  });
  it("une décision inconnue : refusée avant la base", async () => {
    expect(
      await deciderDemande(PRET, formulaire({ requestId: DEMANDE, decision: "peut-être" })),
    ).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("fidèle : demander, puis quitter", async () => {
    expect(await demanderDepartement(PRET, formulaire({ departmentId: DEPT }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("request_department", { p_department: DEPT });
    await quitterDepartement(PRET, formulaire({ departmentId: DEPT }));
    expect(rpc).toHaveBeenLastCalledWith("leave_department", { p_department: DEPT });
  });
  it("la politique de l'église refuse (42501) : « refus » ; déjà demandé (23505) : « deja »", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    expect(await demanderDepartement(PRET, formulaire({ departmentId: DEPT }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23505" } });
    expect(await demanderDepartement(PRET, formulaire({ departmentId: DEPT }))).toEqual({
      etat: "erreur",
      erreur: "deja",
    });
  });
});
