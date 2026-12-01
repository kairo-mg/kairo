import { describe, expect, it } from "vitest";
import fr from "../../../packages/i18n/messages/fr.json";
import { adminMenu, initials, isActiveItem } from "../lib/admin/menu";

// V02-12 · Le menu de l'administration : ce qu'il affiche selon le rôle, l'élément actif, les initiales.
// Rappel (règle 2) : le menu est un confort ; la base refuse ce qu'un rôle n'a pas le droit de faire.

describe("adminMenu", () => {
  it("tout rôle d'administration : le tableau de bord, et rien d'autre tant que les écrans n'existent pas", () => {
    expect(adminMenu({ isSuperAdmin: false, isPrincipalPastor: false })).toEqual([
      { items: [{ href: "/admin", label: "tableauDeBord", icon: "grid" }] },
    ]);
  });

  it("super admin : en plus, « Invitations » et « Rôles » dans le groupe Administration", () => {
    const menu = adminMenu({ isSuperAdmin: true, isPrincipalPastor: false });
    expect(menu).toHaveLength(2);
    expect(menu[1]).toEqual({
      title: "sectionAdministration",
      items: [
        // V07-11
        { href: "/admin/demarrage", label: "demarrage", icon: "award" },
        { href: "/admin/invitations", label: "invitations", icon: "mail" },
        // V08-13
        { href: "/admin/import", label: "import", icon: "upload" },
        // V05-08
        { href: "/admin/statuts", label: "statuts", icon: "flag" },
        { href: "/admin/roles", label: "roles", icon: "key" },
        { href: "/admin/structures", label: "structures", icon: "users" },
        { href: "/admin/parametres", label: "parametres", icon: "sliders" },
        { href: "/admin/acces", label: "acces", icon: "shield" },
      ],
    });
  });

  it("responsable de département (V03-11) : « Demandes d'adhésion » près du tableau de bord", () => {
    expect(
      adminMenu({ isSuperAdmin: false, isPrincipalPastor: false, roles: ["dept_leader"] }),
    ).toEqual([
      {
        items: [
          { href: "/admin", label: "tableauDeBord", icon: "grid" },
          { href: "/admin/fideles", label: "fideles", icon: "user" },
          { href: "/admin/demandes", label: "demandes", icon: "inbox" },
        ],
      },
    ]);
  });

  it("pasteur principal (V02-14) : « Rôles », sans « Invitations » (réservées au super admin)", () => {
    expect(adminMenu({ isSuperAdmin: false, isPrincipalPastor: true })[1]).toEqual({
      title: "sectionAdministration",
      items: [
        { href: "/admin/acces-particuliers", label: "sensitiveAccess", icon: "eye" },
        { href: "/admin/roles", label: "roles", icon: "key" },
        { href: "/admin/structures", label: "structures", icon: "users" },
        { href: "/admin/parametres", label: "parametres", icon: "sliders" },
        { href: "/admin/acces", label: "acces", icon: "shield" },
      ],
    });
  });

  it("chaque libellé et chaque titre de groupe existe dans fr.json (règle 14)", () => {
    const gabarit = fr.admin.gabarit as Record<string, string>;
    for (const groupe of adminMenu({ isSuperAdmin: true, isPrincipalPastor: false })) {
      if (groupe.title !== undefined) expect(gabarit[groupe.title]).toBeTruthy();
      for (const element of groupe.items) expect(gabarit[element.label]).toBeTruthy();
    }
  });

  it("chaque lien reste dans l'administration", () => {
    for (const groupe of adminMenu({ isSuperAdmin: true, isPrincipalPastor: false })) {
      for (const element of groupe.items) expect(element.href).toMatch(/^\/admin(\/|$)/);
    }
  });
});

describe("isActiveItem", () => {
  it("la page elle-même, et les pages en dessous", () => {
    expect(isActiveItem("/admin/invitations", "/admin/invitations")).toBe(true);
    expect(isActiveItem("/admin/invitations/nouvelle", "/admin/invitations")).toBe(true);
  });

  it("le tableau de bord n'est actif que sur /admin, pas sur toutes les pages", () => {
    expect(isActiveItem("/admin", "/admin")).toBe(true);
    expect(isActiveItem("/admin/invitations", "/admin")).toBe(false);
  });

  it("un préfixe qui n'est pas un dossier ne compte pas", () => {
    expect(isActiveItem("/admin/invitations-anciennes", "/admin/invitations")).toBe(false);
  });
});

describe("initials", () => {
  it("prénom et nom, en majuscules", () => {
    expect(initials("pierre", "Paul")).toBe("PP");
  });

  it("par caractère : accents et espaces", () => {
    expect(initials(" Élise", "Ôlé")).toBe("ÉÔ");
  });

  it("un nom vide ne casse rien", () => {
    expect(initials("Marie", "")).toBe("M");
    expect(initials("", "")).toBe("");
  });
});

it("les cultes demandent un module actif et un rôle autorisé", () => {
  const links = (value: Parameters<typeof adminMenu>[0]) =>
    adminMenu(value)
      .flatMap((group) => group.items)
      .map((item) => item.href);
  expect(links({ isSuperAdmin: true, isPrincipalPastor: false, modules: ["presences"] })).toContain(
    "/admin/cultes",
  );
  expect(links({ isSuperAdmin: true, isPrincipalPastor: false, modules: [] })).not.toContain(
    "/admin/cultes",
  );
  expect(
    links({
      isSuperAdmin: false,
      isPrincipalPastor: false,
      roles: ["welcome"],
      modules: ["presences"],
    }),
  ).not.toContain("/admin/cultes");
});

it("les notes déléguées dépendent de l’autorisation SQL et la gestion reste au principal", () => {
  const links = (value: Parameters<typeof adminMenu>[0]) =>
    adminMenu(value)
      .flatMap((group) => group.items)
      .map((item) => item.href);
  expect(links({ isSuperAdmin: true, isPrincipalPastor: false })).not.toContain(
    "/admin/acces-particuliers",
  );
  expect(
    links({ isSuperAdmin: false, isPrincipalPastor: false, hasSensitiveNotes: false }),
  ).not.toContain("/admin/notes-confidentielles");
  expect(
    links({ isSuperAdmin: false, isPrincipalPastor: false, hasSensitiveNotes: true }),
  ).toContain("/admin/notes-confidentielles");
});

it("les alertes pastorales exigent le module et un rôle de suivi", () => {
  const church = {
    isSuperAdmin: false,
    isPrincipalPastor: false,
    roles: ["tribe_leader"],
    modules: ["pastoral_care"],
  };
  const hasAlerts = (value: typeof church) =>
    adminMenu(value)
      .flatMap((group) => group.items)
      .some((item) => item.label === "absenceAlerts");
  expect(hasAlerts(church)).toBe(true);
  expect(hasAlerts({ ...church, modules: [] })).toBe(false);
  expect(hasAlerts({ ...church, roles: ["super_admin"] })).toBe(false);
});

it("V05-05 : « Fidèles à suivre » pour le pasteur et le responsable de tribu, module actif seulement", () => {
  const aSuivre = (value: Parameters<typeof adminMenu>[0]) =>
    adminMenu(value)
      .flatMap((group) => group.items)
      .some((item) => item.href === "/admin/suivi");
  const base = { isSuperAdmin: false, isPrincipalPastor: false, modules: ["pastoral_care"] };
  expect(aSuivre({ ...base, roles: ["pastor"] })).toBe(true);
  expect(aSuivre({ ...base, roles: ["tribe_leader"] })).toBe(true);
  expect(aSuivre({ ...base, roles: ["pastor"], modules: [] })).toBe(false);
  // Décision 21 : ni le super admin, ni l'accueil, ni un responsable de département
  expect(aSuivre({ ...base, isSuperAdmin: true, roles: [] })).toBe(false);
  expect(aSuivre({ ...base, roles: ["welcome", "dept_leader"] })).toBe(false);
});

it("V05-08 : « Statuts et parcours » pour le pasteur et le super admin", () => {
  const statuts = (value: Parameters<typeof adminMenu>[0]) =>
    adminMenu(value)
      .flatMap((group) => group.items)
      .some((item) => item.href === "/admin/statuts");
  expect(statuts({ isSuperAdmin: true, isPrincipalPastor: false })).toBe(true);
  expect(statuts({ isSuperAdmin: false, isPrincipalPastor: false, roles: ["pastor"] })).toBe(true);
  expect(
    statuts({ isSuperAdmin: false, isPrincipalPastor: false, roles: ["welcome", "tribe_leader"] }),
  ).toBe(false);
});

it("V06-06 : « Messages et annonces » pour qui peut écrire, module Annonces actif seulement", () => {
  const messages = (value: Parameters<typeof adminMenu>[0]) =>
    adminMenu(value)
      .flatMap((group) => group.items)
      .some((item) => item.href === "/admin/messages");
  const base = { isSuperAdmin: false, isPrincipalPastor: false, modules: ["announcements"] };
  expect(messages({ ...base, roles: ["pastor"] })).toBe(true);
  expect(messages({ ...base, roles: ["tribe_leader"] })).toBe(true);
  expect(messages({ ...base, roles: ["dept_leader"] })).toBe(true);
  expect(messages({ ...base, isSuperAdmin: true, roles: [] })).toBe(true);
  expect(messages({ ...base, roles: ["pastor"], modules: [] })).toBe(false);
  expect(messages({ ...base, roles: ["welcome", "media", "treasurer"] })).toBe(false);
});

it("V06-11 : « Lancer le direct » pour l'équipe média, le pasteur et le super admin, module Direct actif seulement", () => {
  const direct = (value: Parameters<typeof adminMenu>[0]) =>
    adminMenu(value)
      .flatMap((group) => group.items)
      .some((item) => item.href === "/admin/direct");
  const base = { isSuperAdmin: false, isPrincipalPastor: false, modules: ["live"] };
  expect(direct({ ...base, roles: ["media"] })).toBe(true);
  expect(direct({ ...base, roles: ["pastor"] })).toBe(true);
  expect(direct({ ...base, isSuperAdmin: true, roles: [] })).toBe(true);
  expect(direct({ ...base, roles: ["media"], modules: [] })).toBe(false);
  expect(direct({ ...base, roles: ["welcome", "tribe_leader", "treasurer"] })).toBe(false);
});

it("V07-01 : « Dons » pour le trésorier, le pasteur et le super admin, module Dons actif seulement", () => {
  const dons = (value: Parameters<typeof adminMenu>[0]) =>
    adminMenu(value)
      .flatMap((group) => group.items)
      .some((item) => item.href === "/admin/dons");
  const base = { isSuperAdmin: false, isPrincipalPastor: false, modules: ["donations"] };
  expect(dons({ ...base, roles: ["treasurer"] })).toBe(true);
  expect(dons({ ...base, roles: ["pastor"] })).toBe(true);
  expect(dons({ ...base, isSuperAdmin: true, roles: [] })).toBe(true);
  expect(dons({ ...base, roles: ["treasurer"], modules: [] })).toBe(false);
  expect(dons({ ...base, roles: ["welcome", "media", "tribe_leader", "dept_leader"] })).toBe(false);
});

it("V07-09 : « Exports » pour le pasteur et le super admin (présences ou dons), le trésorier (dons)", () => {
  const exports = (value: Parameters<typeof adminMenu>[0]) =>
    adminMenu(value)
      .flatMap((group) => group.items)
      .some((item) => item.href === "/admin/exports");
  const base = { isSuperAdmin: false, isPrincipalPastor: false };
  expect(exports({ ...base, roles: ["pastor"], modules: ["presences"] })).toBe(true);
  expect(exports({ ...base, isSuperAdmin: true, roles: [], modules: ["donations"] })).toBe(true);
  expect(exports({ ...base, roles: ["treasurer"], modules: ["donations"] })).toBe(true);
  expect(exports({ ...base, roles: ["treasurer"], modules: ["presences"] })).toBe(false);
  expect(
    exports({ ...base, roles: ["welcome", "media"], modules: ["presences", "donations"] }),
  ).toBe(false);
});

it("V07-10 : le compteur « À faire » sur le tableau de bord, seulement s'il reste quelque chose", () => {
  const tableau = (aFaire?: number) =>
    adminMenu({ isSuperAdmin: false, isPrincipalPastor: false, roles: ["pastor"], aFaire })
      .flatMap((group) => group.items)
      .find((item) => item.href === "/admin");
  expect(tableau(3)?.count).toBe(3);
  expect(tableau(0)?.count).toBeUndefined();
  expect(tableau()?.count).toBeUndefined();
});

// Lot D1 · Une icône par entrée, comme sur la planche : deux entrées visibles en même temps ne la partagent jamais
it("chaque entrée du menu a sa propre icône, quel que soit le rôle", () => {
  const menu = adminMenu({
    isSuperAdmin: true,
    isPrincipalPastor: true,
    roles: [
      "pastor",
      "super_admin",
      "treasurer",
      "welcome",
      "dept_leader",
      "tribe_leader",
      "media",
    ],
    modules: ["presences", "agenda", "pastoral_care", "announcements", "live", "donations"],
    hasSensitiveNotes: true,
  });
  const icones = menu.flatMap((groupe) => groupe.items.map((item) => item.icon));
  // Le pied du menu (layout.tsx) : « Votre avis » et « Mes appareils »
  const toutes = [...icones, "chat", "device"];
  expect(icones).toHaveLength(22);
  expect(new Set(toutes).size).toBe(toutes.length);
});
