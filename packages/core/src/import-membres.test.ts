import { describe, expect, it } from "vitest";
import { dateCivileImport, reconnaitreColonnes, simulerImport } from "./import-membres";

const TITRES = [
  "Prénom",
  "Nom",
  "Courriel",
  "Téléphone",
  "Date de naissance",
  "Sexe",
  "Statut",
  "Tribu",
  "Remarque",
];
const contexte = { tribus: ["Tribu Nord"], courrielsExistants: ["deja@exemple.test"] };
const ligne = (o: Partial<Record<string, unknown>> = {}) => [
  o.prenom ?? "Grâce",
  o.nom ?? "Fictive",
  o.courriel ?? "grace@exemple.test",
  o.telephone ?? "",
  o.naissance ?? "14/03/1990",
  o.sexe ?? "F",
  o.statut ?? "Membre",
  o.tribu ?? "tribu nord",
  "",
];

describe("l'import des membres : simulation (V08-13)", () => {
  it("reconnaît les colonnes en français et en anglais, sans accents ni casse", () => {
    expect(
      reconnaitreColonnes(["  PRÉNOM ", "last name", "E-mail", "Date d’arrivée", "Autre"]),
    ).toEqual(["prenom", "nom", "courriel", "arrivee", null]);
  });
  it("lit les dates d'Excel et les dates écrites, refuse les dates impossibles", () => {
    expect(dateCivileImport(new Date(Date.UTC(1990, 2, 14)))).toBe("1990-03-14");
    expect(dateCivileImport("14/03/1990")).toBe("1990-03-14");
    expect(dateCivileImport("1990-3-14")).toBe("1990-03-14");
    expect(dateCivileImport("31/02/1990")).toBeNull();
    expect(dateCivileImport("hier")).toBeNull();
  });
  it("une ligne correcte est prête, avec ses valeurs normalisées", () => {
    const r = simulerImport(TITRES, [ligne()], contexte);
    expect(r.rejetees).toEqual([]);
    expect(r.valides[0]).toMatchObject({
      prenom: "Grâce",
      courriel: "grace@exemple.test",
      naissance: "1990-03-14",
      sexe: "female",
      statut: "member",
      tribu: "tribu nord",
    });
    expect(r.parStatut.member).toBe(1);
    expect(r.colonnesIgnorees).toEqual(["Remarque"]);
  });
  it("rejette avec la raison : prénom vide, courriel faux, sans contact, statut inconnu, date impossible", () => {
    const r = simulerImport(
      TITRES,
      [
        ligne({ prenom: " " }),
        ligne({ courriel: "pas-un-courriel" }),
        ligne({ courriel: " ", telephone: "" }),
        ligne({ statut: "pasteur" }),
        ligne({ naissance: "31/02/1990" }),
      ],
      contexte,
    );
    expect(r.rejetees).toEqual([
      { ligne: 2, raisons: ["prenom"] },
      { ligne: 3, raisons: ["courriel"] },
      { ligne: 4, raisons: ["contact"] },
      { ligne: 5, raisons: ["statut"] },
      { ligne: 6, raisons: ["naissance"] },
    ]);
  });
  it("un enfant n'a pas besoin de contact ; une ligne vide est ignorée", () => {
    const r = simulerImport(
      TITRES,
      [ligne({ courriel: "", statut: "Enfant" }), ["", "", "", "", "", "", "", "", ""]],
      contexte,
    );
    expect(r.total).toBe(1);
    expect(r.parStatut.child).toBe(1);
  });
  it("tribu inconnue, courriel déjà inscrit, doublons (courriel, ou nom et naissance)", () => {
    const r = simulerImport(
      TITRES,
      [
        ligne({ tribu: "Tribu Sud" }),
        ligne({ courriel: "DEJA@exemple.test" }),
        ligne({ courriel: "a@exemple.test" }),
        ligne({ courriel: "a@exemple.test", prenom: "Autre", naissance: "" }),
        ligne({ courriel: "b@exemple.test", prenom: "Paul" }),
        ligne({ courriel: "c@exemple.test", prenom: "paul" }),
      ],
      contexte,
    );
    expect(r.rejetees).toEqual([
      { ligne: 2, raisons: ["tribuInconnue"] },
      { ligne: 3, raisons: ["dejaInscrit"] },
      { ligne: 5, raisons: ["doublon:4"] },
      { ligne: 7, raisons: ["doublon:6"] },
    ]);
    expect(r.valides).toHaveLength(2);
  });
  it("signale les colonnes obligatoires manquantes", () => {
    expect(simulerImport(["Courriel"], [], contexte).colonnesManquantes).toEqual(["prenom", "nom"]);
  });
});
