import { describe, expect, it } from "vitest";
import {
  agendaQuerySchema,
  ajouterJours,
  ajouterMois,
  dateCivile,
  echapperIcs,
  filtrerProgrammes,
  grilleDuMois,
  joursEntre,
  octetsUtf8,
  plierLigneIcs,
  prochaineFin,
  programmeIcs,
  programmesNonFinis,
  regrouperProgrammes,
} from "./agenda";

const TZ = "America/Toronto";
const p = (
  id: string,
  startsAt: string,
  audience: "church" | "tribe" | "department" = "church",
) => ({
  id,
  startsAt,
  audience,
});

describe("dates civiles dans le fuseau de l'église", () => {
  it("23 h 30 à Montréal le 24 novembre est déjà le 25 en UTC", () => {
    expect(dateCivile(new Date("2026-11-25T04:30:00Z"), TZ)).toBe("2026-11-24");
    expect(dateCivile(new Date("2026-11-25T05:30:00Z"), TZ)).toBe("2026-11-25");
  });
  it("jours, mois, compte à rebours, sans glisser au changement d'heure", () => {
    expect(ajouterJours("2026-11-01", 6)).toBe("2026-11-07");
    expect(ajouterJours("2027-03-13", 1)).toBe("2027-03-14");
    expect(joursEntre("2026-11-24", "2026-11-24")).toBe(0);
    expect(joursEntre("2026-11-24", "2026-11-27")).toBe(3);
    expect(joursEntre("2027-03-13", "2027-03-15")).toBe(2);
    expect(ajouterMois("2026-12", 1)).toBe("2027-01");
    expect(ajouterMois("2027-01", -1)).toBe("2026-12");
  });
});

describe("filtres de l'agenda (V06-14)", () => {
  const liste = [p("a", "x"), p("b", "x", "tribe"), p("c", "x", "department")];
  it("Cultes, Ma tribu, Mes départements, Tout", () => {
    expect(filtrerProgrammes(liste, "cultes").map((x) => x.id)).toEqual(["a"]);
    expect(filtrerProgrammes(liste, "tribu").map((x) => x.id)).toEqual(["b"]);
    expect(filtrerProgrammes(liste, "departements").map((x) => x.id)).toEqual(["c"]);
    expect(filtrerProgrammes(liste, "tout")).toHaveLength(3);
  });
  it("une adresse trafiquée revient aux valeurs par défaut", () => {
    expect(
      agendaQuerySchema.parse({ filtre: "x", vue: "annee", jour: "demain", mois: "11" }),
    ).toEqual({
      filtre: "tout",
      vue: "semaine",
      jour: undefined,
      mois: undefined,
    });
    expect(
      agendaQuerySchema.parse({
        filtre: "tribu",
        vue: "mois",
        jour: "2026-11-28",
        mois: "2026-11",
      }),
    ).toEqual({
      filtre: "tribu",
      vue: "mois",
      jour: "2026-11-28",
      mois: "2026-11",
    });
  });
});

describe("regrouperProgrammes", () => {
  it("aujourd'hui, cette semaine (6 jours), puis par mois ; le passé est écarté", () => {
    const groupes = regrouperProgrammes(
      [
        p("mois2", "2026-12-20T15:00:00Z"),
        p("hier", "2026-11-23T15:00:00Z"),
        p("auj", "2026-11-24T15:00:00Z"),
        p("sem", "2026-11-30T15:00:00Z"),
        p("mois1", "2026-12-01T15:00:00Z"),
        // 23 h 30 le 24, heure de Montréal : aujourd'hui, pas demain
        p("soir", "2026-11-25T04:30:00Z"),
      ],
      "2026-11-24",
      TZ,
    );
    expect(groupes.map((g) => [g.type, g.programmes.map((x) => x.id)])).toEqual([
      ["aujourdhui", ["auj", "soir"]],
      ["semaine", ["sem"]],
      ["mois", ["mois1", "mois2"]],
    ]);
    expect(groupes[2]).toMatchObject({ mois: "2026-12" });
  });
});

describe("programmes finis (informations à jour pour tous)", () => {
  const maintenant = new Date("2026-12-22T22:00:00Z");
  const fini = { id: "a", endsAt: "2026-12-22T21:00:00Z" };
  const enCours = { id: "b", endsAt: "2026-12-22T22:30:00Z" };
  const plusTard = { id: "c", endsAt: "2026-12-24T16:30:00Z" };

  it("un programme fini aujourd'hui ne s'affiche plus ; celui en cours, oui", () => {
    expect(programmesNonFinis([fini, enCours, plusTard], maintenant).map((x) => x.id)).toEqual([
      "b",
      "c",
    ]);
  });

  it("un programme qui finit à l'instant même est fini", () => {
    expect(programmesNonFinis([{ id: "d", endsAt: "2026-12-22T22:00:00Z" }], maintenant)).toEqual(
      [],
    );
  });

  it("la prochaine heure de fin, la plus proche, jamais une heure passée", () => {
    expect(prochaineFin([plusTard, fini, enCours], maintenant)).toBe("2026-12-22T22:30:00Z");
    expect(prochaineFin([fini], maintenant)).toBeNull();
    expect(prochaineFin([], maintenant)).toBeNull();
  });

  it("une heure illisible est ignorée", () => {
    expect(prochaineFin([{ endsAt: "pas une date" }, plusTard], maintenant)).toBe(
      "2026-12-24T16:30:00Z",
    );
  });
});

describe("grilleDuMois", () => {
  it("novembre 2026 commence un dimanche : six cases vides avant, lundi d'abord", () => {
    const g = grilleDuMois("2026-11");
    expect(g.slice(0, 7)).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(g.length % 7).toBe(0);
    expect(g.filter(Boolean)).toHaveLength(30);
  });
});

describe("le fichier .ics (V06-15)", () => {
  const ics = programmeIcs({
    uid: "a3000000-0000-4000-8000-000000000001@kairo",
    title: "Soirée de prière, louange; partage",
    startsAt: "2026-11-26T00:00:00.000Z",
    endsAt: "2026-11-26T02:00:00Z",
    location: "Salle principale\nentrée B",
    maintenant: new Date("2026-11-24T12:00:00Z"),
  });
  it("un événement, heures en UTC, lignes CRLF", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics).toContain("\r\nDTSTART:20261126T000000Z\r\n");
    expect(ics).toContain("\r\nDTEND:20261126T020000Z\r\n");
    expect(ics).toContain("\r\nDTSTAMP:20261124T120000Z\r\n");
    expect(ics).toContain("\r\nUID:a3000000-0000-4000-8000-000000000001@kairo\r\n");
    expect(ics.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/\n|\r/);
  });
  it("le texte est échappé (virgule, point-virgule, retour à la ligne, barre oblique inverse)", () => {
    expect(ics).toContain("SUMMARY:Soirée de prière\\, louange\\; partage");
    expect(ics).toContain("LOCATION:Salle principale\\nentrée B");
    expect(echapperIcs("a\\b")).toBe("a\\\\b");
  });
  it("octets UTF-8", () => {
    expect(["a", "é", "€", "🙏"].map(octetsUtf8)).toEqual([1, 2, 3, 4]);
  });
  it("une ligne longue est pliée à 75 octets sans couper un caractère accentué", () => {
    const longue = `SUMMARY:${"é".repeat(60)}`;
    const pliee = plierLigneIcs(longue);
    for (const ligne of pliee.split("\r\n"))
      expect([...ligne].reduce((n, c) => n + octetsUtf8(c), 0)).toBeLessThanOrEqual(75);
    expect(
      pliee
        .split("\r\n")
        .map((l, i) => (i === 0 ? l : l.slice(1)))
        .join(""),
    ).toBe(longue);
  });
  it("sans lieu : pas de ligne LOCATION", () => {
    expect(
      programmeIcs({
        uid: "u",
        title: "T",
        startsAt: "2026-11-26T00:00:00Z",
        endsAt: "2026-11-26T01:00:00Z",
        location: " ",
        maintenant: new Date(),
      }),
    ).not.toContain("LOCATION");
  });
});
