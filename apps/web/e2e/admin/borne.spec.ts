import { expect, test } from "../fixtures";
import { seConnecterAdmin } from "./aides";

// Lot D4 · La borne d'accueil (/admin/pointage/borne) : refusée au média, même par adresse directe. Son parcours
// complet (plein écran, recherche, un toucher qui pointe) est vérifié dans pointage.spec.ts, sur le culte que ce test
// crée : une borne qui créerait ses propres cultes changerait les écrans que vérifient les autres tests.
const BASE = "http://vdh.localhost:3000";

test("la borne : refusée au média, même par adresse directe", async ({ page }) => {
  await seConnecterAdmin(page, "media@test.local");
  expect(
    (await page.goto(`${BASE}/admin/pointage/borne`, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);
});
