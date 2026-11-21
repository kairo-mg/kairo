import { describe, expect, it } from "vitest";
import { isLocalUrl, percentile } from "./load-attendance.mjs";
describe("garde-fou de charge locale", () => {
  it.each(["http://127.0.0.1:54321", "http://localhost:54321", "http://[::1]:54321"])(
    "accepte %s",
    (url) => expect(isLocalUrl(url)).toBe(true),
  );
  it.each([
    "https://project.supabase.co",
    "http://127.0.0.1.example.com:54321",
    "http://localhost:3000",
    "https://localhost:54321",
    "http://secret@localhost:54321",
    "invalide",
  ])("refuse %s", (url) => expect(isLocalUrl(url)).toBe(false));
  it("calcule les percentiles sans changer les mesures", () => {
    const values = [10, 1, 5, 3, 100];
    expect(percentile(values, 50)).toBe(5);
    expect(percentile(values, 95)).toBe(100);
    expect(values).toEqual([10, 1, 5, 3, 100]);
    expect(percentile([], 95)).toBe(0);
  });
});
