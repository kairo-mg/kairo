import { describe, expect, it } from "vitest";
import { FOLLOW_UP_STATES, followUpFilterSchema } from "./follow-up";

describe("filtre des fidèles à suivre (V05-05)", () => {
  it.each(FOLLOW_UP_STATES)("%s : accepté", (etat) => {
    expect(followUpFilterSchema.parse(etat)).toBe(etat);
  });
  it.each([undefined, "", "closed", "to_call'; drop table", ["to_call"]])(
    "%j : « tous »",
    (valeur) => {
      expect(followUpFilterSchema.parse(valeur)).toBeUndefined();
    },
  );
});
