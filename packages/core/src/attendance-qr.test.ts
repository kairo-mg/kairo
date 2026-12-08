import { expect, it } from "vitest";
import {
  qrToken,
  qrWindow,
  signEntryCookie,
  signRegistrationCookie,
  verifyEntryCookie,
  verifyRegistrationCookie,
  verifyQrToken,
} from "./qr";
const secret = "une-cle-fictive-pour-les-tests-au-moins-trente-deux";
const now = 1800000000000;
const scope = {
  community: "00000000-0000-4000-8000-000000000001",
  slug: "eglise-fictive",
  service: "00000000-0000-4000-8000-000000000002",
};
it("lie le jeton au culte, à l'église et à sa fenêtre", async () => {
  const token = await qrToken(secret, scope, qrWindow(now));
  expect(await verifyQrToken(secret, scope, token, now)).toBe(true);
  expect(await verifyQrToken(secret, { ...scope, service: "autre" }, token, now)).toBe(false);
  expect(
    await verifyQrToken(secret, { community: scope.community, slug: scope.slug }, token, now),
  ).toBe(false);
  expect(await verifyQrToken(secret, scope, token, now + 120000)).toBe(false);
});
it("conserve l'heure initiale dans la continuation et distingue les signatures", async () => {
  const entry = await signEntryCookie(secret, scope, now);
  const read = await verifyEntryCookie(secret, entry, now);
  expect(read).toEqual({ ...scope, scannedAt: now });
  const continuation = await signRegistrationCookie(secret, read!, now + 60000);
  expect(await verifyRegistrationCookie(secret, continuation, now + 1800000)).toEqual({
    ...scope,
    scannedAt: now,
  });
  expect(await verifyEntryCookie(secret, entry, now + 1200000)).toBeNull();
  expect(await verifyRegistrationCookie(secret, continuation, now + 3660000)).toBeNull();
  expect(await verifyEntryCookie(secret, continuation, now)).toBeNull();
  expect(await verifyRegistrationCookie(secret, entry, now)).toBeNull();
  expect(
    await verifyRegistrationCookie(
      secret,
      continuation.replace(scope.service, scope.community),
      now,
    ),
  ).toBeNull();
});
