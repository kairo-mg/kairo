import { describe, expect, it } from "vitest";
import { occurrenceDates, recurrenceRule, serviceSchema } from "./services";

describe("cultes récurrents", () => {
  it("prépare huit dimanches à la même heure civile, même en novembre", () => {
    const dates = occurrenceDates("2026-10-18T10:00:00", "weekly");
    expect(dates).toHaveLength(8);
    expect(dates[7]).toBe("2026-12-06T10:00:00");
    expect(recurrenceRule(dates[0]!, "weekly")).toBe("FREQ=WEEKLY;BYDAY=SU");
  });
  it("ne transforme pas le 31 février en mars", () => {
    expect(occurrenceDates("2027-01-31T10:00:00", "monthly")).toEqual(["2027-01-31T10:00:00"]);
    expect(recurrenceRule("2027-01-31T10:00:00", "monthly")).toBe("FREQ=MONTHLY;BYMONTHDAY=31");
  });
  it("ne répète pas un événement ponctuel", () => {
    expect(occurrenceDates("2026-11-20T10:00:00", "none")).toEqual(["2026-11-20T10:00:00"]);
    expect(recurrenceRule("2026-11-20T10:00:00", "none")).toBeNull();
    expect(() => occurrenceDates("invalide", "weekly")).toThrow();
  });
  it("refuse les identifiants, durées, dates et publics incohérents", () => {
    const value = {
      typeId: "00000000-0000-4000-8000-000000000001",
      title: "Culte (fictif)",
      localStart: "2026-11-20T10:00:00",
      duration: 60,
      audience: "church",
      location: "",
      recurrence: "none",
    };
    expect(serviceSchema.safeParse(value).success).toBe(true);
    for (const change of [
      { duration: 0 },
      { duration: 1441 },
      { typeId: "faux" },
      { title: " " },
      { audience: "tribe" },
      { localStart: "2026-02-30T10:00:00" },
    ])
      expect(serviceSchema.safeParse({ ...value, ...change }).success).toBe(false);
  });
});
