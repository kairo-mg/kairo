import { describe, expect, it } from "vitest";
import { avisSchema, pageDOrigine, triAvisSchema } from "./avis";

describe("avis (V08-02)", () => {
  it("accepte un message et un chemin de l'application", () => {
    expect(avisSchema.parse({ page: "/agenda", message: "  Retour fictif  " })).toEqual({
      page: "/agenda",
      message: "Retour fictif",
    });
  });
  it("refuse un message vide ou trop long, et une adresse externe", () => {
    expect(avisSchema.safeParse({ page: "/", message: "   " }).success).toBe(false);
    expect(avisSchema.safeParse({ page: "/", message: "a".repeat(2001) }).success).toBe(false);
    expect(avisSchema.safeParse({ page: "https://ailleurs.test", message: "x" }).success).toBe(
      false,
    );
    expect(avisSchema.safeParse({ page: "//ailleurs.test", message: "x" }).success).toBe(false);
  });
  it("l'écran d'origine : gardé s'il est valable, sinon le repli", () => {
    expect(pageDOrigine("/moi/reglages", "/moi")).toBe("/moi/reglages");
    expect(pageDOrigine("//ailleurs.test", "/moi")).toBe("/moi");
    expect(pageDOrigine(undefined, "/admin")).toBe("/admin");
    expect(pageDOrigine(["/a", "/b"], "/admin")).toBe("/admin");
  });
  it("le tri : un niveau connu, « fait » coché ou non", () => {
    const id = "fb000000-0000-4000-8000-000000000001";
    expect(triAvisSchema.parse({ feedbackId: id, severity: "blocking", done: "oui" })).toEqual({
      feedbackId: id,
      severity: "blocking",
      done: true,
    });
    expect(triAvisSchema.parse({ feedbackId: id, severity: "later" }).done).toBe(false);
    expect(triAvisSchema.safeParse({ feedbackId: id, severity: "urgent" }).success).toBe(false);
  });
});
