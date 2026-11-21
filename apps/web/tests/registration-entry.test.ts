import { signEntryCookie, signRegistrationCookie } from "@kairo/core";
import { beforeEach, expect, it, vi } from "vitest";
import { readRegistrationEntry } from "../lib/qr";
const secret = "un-secret-de-test-fictif-au-moins-trente-deux";
const scope = {
  community: "00000000-0000-4000-8000-000000000001",
  slug: "eglise-fictive",
  service: "00000000-0000-4000-8000-000000000002",
};
beforeEach(() => {
  vi.stubEnv("QR_SIGNING_SECRET", secret);
});
it("une continuation ouvre uniquement sa communauté et garde l'heure du scan initial", async () => {
  const scan = Date.now() - 1800000;
  const continuation = await signRegistrationCookie(
    secret,
    { ...scope, scannedAt: scan },
    Date.now() - 60000,
  );
  expect(await readRegistrationEntry(undefined, continuation, scope.community)).toMatchObject({
    ...scope,
    scannedAt: Math.floor(scan / 1000) * 1000,
  });
  expect(await readRegistrationEntry(undefined, continuation, "autre")).toBeNull();
  expect(await readRegistrationEntry("utilisee", continuation, scope.community)).toBeNull();
});
it("sans signature ni continuation valable : fermé", async () => {
  expect(await readRegistrationEntry(undefined, undefined, scope.community)).toBeNull();
  const entry = await signEntryCookie(secret, scope, Date.now() - 1200001);
  expect(await readRegistrationEntry(entry, undefined, scope.community)).toBeNull();
});
