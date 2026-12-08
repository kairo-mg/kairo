import { beforeEach, describe, expect, it, vi } from "vitest";

// V03-10, V03-14 · Les actions des groupes et des réglages : formulaire validé (Zod) AVANT la base, l'église ACTIVE,
// les erreurs de la base traduites (refus, nom déjà pris, groupe encore lié à un responsable).
const { getServerSupabase, getActiveChurch } = vi.hoisted(() => ({
  getServerSupabase: vi.fn(),
  getActiveChurch: vi.fn(),
}));
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/auth", () => ({ getActiveChurch }));

import { enregistrerReglages } from "../app/admin/(espace)/parametres/actions";
import {
  archiverGroupe,
  changerPresentation,
  creerGroupe,
  renommerGroupe,
} from "../app/admin/(espace)/structures/actions";

const EGLISE = "0c000000-0000-4000-8000-000000000001";
const TRIBU = "d1000000-0000-4000-8000-000000000001";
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
    name: "Saint-Hyacinthe",
    timezone: "America/Toronto",
    isSuperAdmin: true,
  });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("groupes", () => {
  it("créer : dans l'église ACTIVE, nom nettoyé", async () => {
    expect(await creerGroupe(PRET, formulaire({ type: "tribe", name: "  Tribu Nord " }))).toEqual({
      etat: "fait",
    });
    expect(rpc).toHaveBeenCalledWith("create_group", {
      p_church: EGLISE,
      p_type: "tribe",
      p_name: "Tribu Nord",
    });
  });
  it("créer sans nom : « formulaire », la base n'est pas appelée", async () => {
    expect(await creerGroupe(PRET, formulaire({ type: "tribe", name: " " }))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("un nom déjà pris (23505) : « deja »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505" } });
    expect(await creerGroupe(PRET, formulaire({ type: "department", name: "Louange" }))).toEqual({
      etat: "erreur",
      erreur: "deja",
    });
  });
  it("renommer : rename_group", async () => {
    await renommerGroupe(PRET, formulaire({ type: "tribe", groupId: TRIBU, name: "Tribu Une" }));
    expect(rpc).toHaveBeenCalledWith("rename_group", {
      p_type: "tribe",
      p_group: TRIBU,
      p_name: "Tribu Une",
    });
  });
  it("archiver un groupe qui a encore un responsable (23503) : « lie »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23503" } });
    expect(await archiverGroupe(PRET, formulaire({ type: "tribe", groupId: TRIBU }))).toEqual({
      etat: "erreur",
      erreur: "lie",
    });
  });
  it("la base refuse (42501) : « refus »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await archiverGroupe(PRET, formulaire({ type: "tribe", groupId: TRIBU }))).toEqual({
      etat: "erreur",
      erreur: "refus",
    });
  });
});

describe("réglages", () => {
  it("enregistrer : update_church_settings, avec des nombres", async () => {
    expect(
      await enregistrerReglages(
        PRET,
        formulaire({ absenceThreshold: "3", deptJoinPolicy: "members", notesRetentionYears: "7" }),
      ),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("update_church_settings", {
      p_church: EGLISE,
      p_absence_threshold: 3,
      p_dept_join_policy: "members",
      p_notes_retention_years: 7,
    });
  });
  it("une durée de 11 ans : « formulaire », la base n'est pas appelée", async () => {
    expect(
      await enregistrerReglages(
        PRET,
        formulaire({ absenceThreshold: "3", deptJoinPolicy: "members", notesRetentionYears: "11" }),
      ),
    ).toEqual({ etat: "erreur", erreur: "formulaire" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("un autre que le pasteur principal change la durée (42501 du déclencheur) : « refus »", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(
      await enregistrerReglages(
        PRET,
        formulaire({ absenceThreshold: "3", deptJoinPolicy: "members", notesRetentionYears: "8" }),
      ),
    ).toEqual({ etat: "erreur", erreur: "refus" });
  });
});

// Socle de la planche · icône d'un département, lien WhatsApp d'une tribu
describe("changerPresentation", () => {
  it("l'icône d'un département, de la liste fermée", async () => {
    expect(
      await changerPresentation(
        PRET,
        formulaire({ type: "department", groupId: TRIBU, icon: "music" }),
      ),
    ).toEqual({ etat: "fait" });
    expect(rpc).toHaveBeenCalledWith("set_group_presentation", {
      p_type: "department",
      p_group: TRIBU,
      p_icon: "music",
      p_whatsapp: null,
    });
  });

  it("aucune icône : null", async () => {
    await changerPresentation(PRET, formulaire({ type: "department", groupId: TRIBU, icon: "" }));
    expect(rpc).toHaveBeenCalledWith("set_group_presentation", {
      p_type: "department",
      p_group: TRIBU,
      p_icon: null,
      p_whatsapp: null,
    });
  });

  it("le lien WhatsApp d'une tribu, nettoyé ; vide pour le retirer", async () => {
    await changerPresentation(
      PRET,
      formulaire({
        type: "tribe",
        groupId: TRIBU,
        whatsapp: " https://chat.whatsapp.com/AbCdEfGhIj12345 ",
      }),
    );
    expect(rpc).toHaveBeenLastCalledWith("set_group_presentation", {
      p_type: "tribe",
      p_group: TRIBU,
      p_icon: null,
      p_whatsapp: "https://chat.whatsapp.com/AbCdEfGhIj12345",
    });
    await changerPresentation(PRET, formulaire({ type: "tribe", groupId: TRIBU, whatsapp: "" }));
    expect(rpc).toHaveBeenLastCalledWith("set_group_presentation", {
      p_type: "tribe",
      p_group: TRIBU,
      p_icon: null,
      p_whatsapp: null,
    });
  });

  it("refuse une icône hors liste ou un autre lien, sans appeler la base", async () => {
    for (const champs of <Record<string, string>[]>[
      { type: "department", groupId: TRIBU, icon: "guitare" },
      { type: "tribe", groupId: TRIBU, whatsapp: "https://exemple.test/groupe" },
      { type: "tribe", groupId: "pas-un-uuid", whatsapp: "" },
    ]) {
      expect(await changerPresentation(PRET, formulaire(champs))).toEqual({
        etat: "erreur",
        erreur: "formulaire",
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("un refus de la base est rendu tel quel", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "refus" } });
    expect(
      await changerPresentation(
        PRET,
        formulaire({ type: "department", groupId: TRIBU, icon: "door" }),
      ),
    ).toEqual({ etat: "erreur", erreur: "refus" });
  });
});
