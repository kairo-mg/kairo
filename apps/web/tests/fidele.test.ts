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
// Paliers mesurés à 360 px (23 déc. 2026) : « Bonjour, Grâce » était coupé en « Bonjour, G… » avec la lampe.
describe("tailleDuBonjour", () => {
  it.each([
    ["Bonjour, Grâce", "text-greeting"],
    ["Bonjour, Lectrice", "text-title"],
    ["Bonjour, Jean-Baptiste", "text-item"],
  ])("%s : %s", (texte, attendu) => {
    expect(tailleDuBonjour(texte)).toBe(attendu);
  });
  it("avec la lampe de la série, la place est plus courte : les paliers baissent", () => {
    expect(tailleDuBonjour("Bonjour, Jo", true)).toBe("text-greeting");
    expect(tailleDuBonjour("Bonjour, Grâce", true)).toBe("text-title");
    expect(tailleDuBonjour("Bonjour, Lectrice", true)).toBe("text-item");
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
  maison?: { data: unknown; error?: unknown } | Error;
}) {
  const rpc = vi.fn(async (nom: string) => {
    if (nom === "my_home_church") {
      if (options.maison instanceof Error) throw options.maison;
      return { error: null, ...(options.maison ?? { data: [] }) };
    }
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

// Lot P2 · L'église du fidèle vient de my_home_church : UN appel, avec la communauté (la base retrouve la personne)
const COMMUNAUTE = "0a000000-0000-4000-8000-000000000001";
const MAISON = {
  person_id: PERSONNE,
  membership_id: APPARTENANCE,
  church_id: EGLISE,
  church_name: "Église fictive",
  timezone: "America/Vancouver",
};

describe("appartenanceDuFidele, egliseDuFidele, fuseauDeLEgliseDuFidele", () => {
  it("rend l'église, l'appartenance, le nom et le fuseau en UN appel à my_home_church", async () => {
    const { client, rpc, from } = clientFictif({ maison: { data: [MAISON] } });
    expect(await appartenanceDuFidele(client, COMMUNAUTE)).toEqual({
      eglise: EGLISE,
      appartenance: APPARTENANCE,
      personne: PERSONNE,
      nomEglise: "Église fictive",
      timeZone: "America/Vancouver",
    });
    expect(rpc).toHaveBeenCalledWith("my_home_church", { p_community: COMMUNAUTE });
    expect(from).not.toHaveBeenCalled();
    expect(await egliseDuFidele(client, COMMUNAUTE)).toBe(EGLISE);
    expect(await fuseauDeLEgliseDuFidele(client, COMMUNAUTE)).toEqual({
      timeZone: "America/Vancouver",
      nomEglise: "Église fictive",
    });
    // Le fuseau vient de la même ligne : jamais my_member_card en plus
    expect(rpc).not.toHaveBeenCalledWith("my_member_card", expect.anything());
  });
  it("aucune appartenance, une erreur ou une panne : null, et le fuseau de repli", async () => {
    for (const maison of [
      { data: [] },
      { data: null, error: { code: "42501" } },
      new Error("panne"),
    ]) {
      const { client } = clientFictif({ maison });
      expect(await appartenanceDuFidele(client, COMMUNAUTE)).toBeNull();
      expect(await egliseDuFidele(client, COMMUNAUTE)).toBeNull();
      expect(await fuseauDeLEgliseDuFidele(client, COMMUNAUTE)).toEqual({
        timeZone: "UTC",
        nomEglise: null,
      });
    }
  });
});
