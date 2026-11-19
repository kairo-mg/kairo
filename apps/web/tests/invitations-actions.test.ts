import { hashInvitationToken } from "@kairo/core";
import type * as EmailModule from "../lib/email";
import { beforeEach, describe, expect, it, vi } from "vitest";

// V02-09, V02-13 · Inviter : dans l'église ACTIVE, et seulement si l'on y est super admin, le jeton jamais stocké (seulement son empreinte), le courriel
// envoyé avec le bon lien, l'invitation annulée si le courriel ne part pas, rien de secret dans le journal.
const { getServerSupabase, getCurrentCommunity, getActiveChurch, headers, sendEmail } = vi.hoisted(
  () => ({
    getServerSupabase: vi.fn(),
    getCurrentCommunity: vi.fn(),
    getActiveChurch: vi.fn(),
    headers: vi.fn(),
    sendEmail: vi.fn(),
  }),
);
vi.mock("../lib/supabase/server", () => ({ getServerSupabase }));
vi.mock("../lib/community", () => ({ getCurrentCommunity }));
vi.mock("../lib/auth", () => ({ getActiveChurch }));
vi.mock("next/headers", () => ({ headers }));
vi.mock("../lib/email", async (original) => ({
  ...(await original<typeof EmailModule>()),
  sendEmail,
}));
// Traductions et formats : on garde la clé et les valeurs, pour voir ce qui est assemblé
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string, valeurs?: Record<string, string>) =>
    valeurs ? `${cle} ${JSON.stringify(valeurs)}` : cle,
  getFormatter: async () => ({
    dateTime: (_date: Date, options: { timeZone: string }) => `date[${options.timeZone}]`,
  }),
}));

import { annulerInvitation, inviter } from "../app/admin/(espace)/invitations/actions";

const ST_HYACINTHE = {
  id: "0c000000-0000-4000-8000-000000000001",
  name: "Vases d'honneur Saint-Hyacinthe",
  timezone: "America/Toronto",
  isSuperAdmin: true,
};
const rpc = vi.fn();
const PRET = { etat: "pret" as const };

function formulaire(
  champs: Partial<Record<"email" | "firstName" | "lastName" | "role", string>> = {},
) {
  const f = new FormData();
  const tout = {
    email: "nouvelle@test.local",
    firstName: "Nouvelle",
    lastName: "Accueil",
    role: "welcome",
    ...champs,
  };
  for (const [nom, valeur] of Object.entries(tout)) f.set(nom, valeur);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  getServerSupabase.mockResolvedValue({ rpc });
  getCurrentCommunity.mockResolvedValue({
    id: "0a000000-0000-4000-8000-000000000001",
    name: "Vases d'honneur",
  });
  getActiveChurch.mockResolvedValue(ST_HYACINTHE);
  headers.mockResolvedValue(new Headers({ host: "vdh.localhost:3000" }));
  rpc.mockResolvedValue({ data: "1e000000-0000-4000-8000-000000000001", error: null });
  sendEmail.mockResolvedValue(undefined);
});

describe("inviter", () => {
  it("crée l'invitation dans l'église du super admin et envoie le lien ; seule l'empreinte va à la base", async () => {
    expect(await inviter(PRET, formulaire({ email: " Nouvelle@Test.Local " }))).toEqual({
      etat: "envoyee",
      email: "nouvelle@test.local",
    });
    const [fonction, parametres] = rpc.mock.calls[0]!;
    expect(fonction).toBe("create_invitation");
    expect(parametres).toMatchObject({
      p_church: ST_HYACINTHE.id,
      p_email: "nouvelle@test.local",
      p_role: "welcome",
    });
    expect(parametres.p_token_hash).toMatch(/^[0-9a-f]{64}$/);

    const courriel = sendEmail.mock.calls[0]![0];
    expect(courriel.to).toBe("nouvelle@test.local");
    const jeton = /\/admin\/invitation\?jeton=([A-Za-z0-9_-]{43})/.exec(courriel.text)?.[1];
    expect(jeton, "le lien contient le jeton").toBeDefined();
    expect(courriel.text).toContain("http://vdh.localhost:3000/admin/invitation?jeton=");
    expect(await hashInvitationToken(jeton!)).toBe(parametres.p_token_hash);
    // Règle 7 : la date d'expiration dans le fuseau de l'église
    expect(courriel.text).toContain("date[America/Toronto]");
  });

  it("un nom piégé ne devient pas du HTML dans le courriel", async () => {
    await inviter(PRET, formulaire({ firstName: "<script>x</script>" }));
    const courriel = sendEmail.mock.calls[0]![0];
    expect(courriel.html).not.toContain("<script>");
    expect(courriel.html).toContain("&lt;script&gt;");
  });

  it.each([
    ["un rôle sensible (pasteur)", { role: "pastor" }],
    ["un rôle sensible (trésorier)", { role: "treasurer" }],
    ["le rôle membre", { role: "member" }],
    ["un courriel invalide", { email: "pas-un-courriel" }],
    ["un prénom vide", { firstName: " " }],
  ])("refuse %s avant la base", async (_cas, champs) => {
    expect(await inviter(PRET, formulaire(champs))).toEqual({
      etat: "erreur",
      erreur: "formulaire",
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("pas super admin (accueil) : refus, rien n'est créé", async () => {
    getActiveChurch.mockResolvedValue({ ...ST_HYACINTHE, isSuperAdmin: false });
    expect(await inviter(PRET, formulaire())).toEqual({ etat: "erreur", erreur: "refus" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("super admin d'une AUTRE église que l'église active : refus dans l'église active (V02-13)", async () => {
    // L'église active est celle où la personne est média : elle n'y invite pas, même si elle est super admin ailleurs
    getActiveChurch.mockResolvedValue({ ...ST_HYACINTHE, isSuperAdmin: false });
    expect(await inviter(PRET, formulaire())).toEqual({ etat: "erreur", erreur: "refus" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("aucune église active : refus", async () => {
    getActiveChurch.mockResolvedValue(null);
    expect(await inviter(PRET, formulaire())).toEqual({ etat: "erreur", erreur: "refus" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("la base refuse (42501) : « refus », aucun courriel", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await inviter(PRET, formulaire())).toEqual({ etat: "erreur", erreur: "refus" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("le courriel ne part pas : l'invitation est annulée aussitôt", async () => {
    sendEmail.mockRejectedValue(new Error("refusé"));
    expect(await inviter(PRET, formulaire())).toEqual({ etat: "erreur", erreur: "technique" });
    expect(rpc).toHaveBeenLastCalledWith("revoke_invitation", {
      p_invitation: "1e000000-0000-4000-8000-000000000001",
    });
  });

  it("le journal ne contient ni le courriel, ni le nom, ni le jeton", async () => {
    sendEmail.mockRejectedValue(new Error("refusé"));
    await inviter(PRET, formulaire({ email: "secret@test.local", firstName: "Secrète" }));
    const journal = JSON.stringify(vi.mocked(console.warn).mock.calls);
    expect(journal).not.toContain("secret@test.local");
    expect(journal).not.toContain("Secrète");
    expect(journal).not.toMatch(/[A-Za-z0-9_-]{43}/);
  });
});

describe("annulerInvitation", () => {
  it("annule par la base, qui vérifie les droits", async () => {
    const f = new FormData();
    f.set("id", "1e000000-0000-4000-8000-000000000001");
    await annulerInvitation(f);
    expect(rpc).toHaveBeenCalledWith("revoke_invitation", {
      p_invitation: "1e000000-0000-4000-8000-000000000001",
    });
  });

  it.each(["", "pas-un-identifiant", "1e000000'; drop table invitations; --"])(
    "ignore un identifiant invalide %j",
    async (id) => {
      const f = new FormData();
      f.set("id", id);
      await annulerInvitation(f);
      expect(rpc).not.toHaveBeenCalled();
    },
  );
});
