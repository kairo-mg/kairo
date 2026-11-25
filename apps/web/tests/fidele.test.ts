import type { SessionClient } from "@kairo/db";
import { describe, expect, it, vi } from "vitest";
import {
  appartenanceDuFidele,
  egliseDuFidele,
  FUSEAU_DE_REPLI,
  fuseauDeLEgliseDuFidele,
  fuseauDuFidele,
  tailleDuBonjour,
} from "../lib/fidele";

// V06-02 · « Bonjour, prénom » sur une seule ligne : la taille baisse par paliers, puis le texte est coupé (« … »).
describe("tailleDuBonjour", () => {
  it.each([
    ["Bonjour, Grâce", "text-greeting"],
    ["Bonjour, Jean-Baptiste", "text-title"],
    ["Bonjour, Marie-Emmanuelle-Christelle", "text-item"],
  ])("%s : %s", (texte, attendu) => {
    expect(tailleDuBonjour(texte)).toBe(attendu);
  });
  it("avec la lampe de la série, les paliers baissent (« Bonjour, Lectrice » en plus petit)", () => {
    expect(tailleDuBonjour("Bonjour, Lectrice")).toBe("text-greeting");
    expect(tailleDuBonjour("Bonjour, Lectrice", true)).toBe("text-title");
    expect(tailleDuBonjour("Bonjour, Grâce", true)).toBe("text-greeting");
  });
  it("compte les caractères, pas les octets (« É » vaut un)", () => {
    expect(tailleDuBonjour("Bonjour, Élisabéthé")).toBe("text-title");
  });
});

// Le fuseau de l'église du fidèle : my_member_card le rend dès que la personne y a une appartenance active, avec ou sans
// verset du jour ; sans ligne (ou en erreur), repli explicite sur UTC, sans planter.
const EGLISE = "0c000000-0000-4000-8000-000000000001";
const APPARTENANCE = "0d000000-0000-4000-8000-000000000001";
const PERSONNE = "0b000000-0000-4000-8000-000000000001";

function clientFictif(options: {
  carte?: { data: unknown; error?: unknown } | Error;
  appartenances?: { id: string; church_id: string }[];
}) {
  const rpc = vi.fn(async () => {
    if (options.carte instanceof Error) throw options.carte;
    return options.carte ?? { data: [], error: null };
  });
  const filtres: [string, ...unknown[]][] = [];
  const requete = {
    select: (...a: unknown[]) => (filtres.push(["select", ...a]), requete),
    eq: (...a: unknown[]) => (filtres.push(["eq", ...a]), requete),
    is: (...a: unknown[]) => (filtres.push(["is", ...a]), requete),
    order: (...a: unknown[]) => (filtres.push(["order", ...a]), requete),
    limit: async () => ({ data: options.appartenances ?? [], error: null }),
  };
  const from = vi.fn(() => requete);
  // Seules rpc et from servent ici : le reste du client n'est pas appelé
  return { client: { rpc, from } as unknown as SessionClient, rpc, from, filtres };
}

describe("fuseauDuFidele", () => {
  it("ligne présente : le fuseau et le nom de l'église, par my_member_card", async () => {
    const { client, rpc } = clientFictif({
      carte: {
        data: [{ timezone: "America/Toronto", church_name: "Église fictive" }],
        error: null,
      },
    });
    expect(await fuseauDuFidele(client, EGLISE)).toEqual({
      timeZone: "America/Toronto",
      nomEglise: "Église fictive",
    });
    expect(rpc).toHaveBeenCalledWith("my_member_card", { p_church: EGLISE });
  });
  it("aucune ligne : repli sur UTC, sans nom", async () => {
    const { client } = clientFictif({ carte: { data: [], error: null } });
    expect(await fuseauDuFidele(client, EGLISE)).toEqual({
      timeZone: FUSEAU_DE_REPLI,
      nomEglise: null,
    });
    expect(FUSEAU_DE_REPLI).toBe("UTC");
  });
  it("erreur de la base ou exception : le même repli, sans planter", async () => {
    const enErreur = clientFictif({ carte: { data: null, error: { code: "57014" } } });
    expect(await fuseauDuFidele(enErreur.client, EGLISE)).toEqual({
      timeZone: "UTC",
      nomEglise: null,
    });
    const enPanne = clientFictif({ carte: new Error("réseau") });
    expect(await fuseauDuFidele(enPanne.client, EGLISE)).toEqual({
      timeZone: "UTC",
      nomEglise: null,
    });
  });
});

describe("appartenanceDuFidele, egliseDuFidele, fuseauDeLEgliseDuFidele", () => {
  it("rend l'église ET l'appartenance de SA fiche (non archivée, église d'origine d'abord)", async () => {
    const { client, from, filtres } = clientFictif({
      appartenances: [{ id: APPARTENANCE, church_id: EGLISE }],
    });
    expect(await appartenanceDuFidele(client, PERSONNE)).toEqual({
      eglise: EGLISE,
      appartenance: APPARTENANCE,
    });
    expect(from).toHaveBeenCalledWith("memberships");
    expect(filtres).toContainEqual(["eq", "person_id", PERSONNE]);
    expect(filtres).toContainEqual(["is", "archived_at", null]);
    expect(filtres).toContainEqual(["order", "is_home_church", { ascending: false }]);
    expect(await egliseDuFidele(client, PERSONNE)).toBe(EGLISE);
  });
  it("aucune appartenance : null, et le fuseau de repli sans appeler my_member_card", async () => {
    const { client, rpc } = clientFictif({ appartenances: [] });
    expect(await appartenanceDuFidele(client, PERSONNE)).toBeNull();
    expect(await egliseDuFidele(client, PERSONNE)).toBeNull();
    expect(await fuseauDeLEgliseDuFidele(client, PERSONNE)).toEqual({
      timeZone: "UTC",
      nomEglise: null,
    });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("avec une appartenance : le fuseau de cette église", async () => {
    const { client, rpc } = clientFictif({
      appartenances: [{ id: APPARTENANCE, church_id: EGLISE }],
      carte: { data: [{ timezone: "America/Vancouver", church_name: "Église fictive" }] },
    });
    expect((await fuseauDeLEgliseDuFidele(client, PERSONNE)).timeZone).toBe("America/Vancouver");
    expect(rpc).toHaveBeenCalledWith("my_member_card", { p_church: EGLISE });
  });
});
